#include "embedded/messages/ServiceMessage.hpp"
#include "embedded/core/CanDevice.hpp"
#include "embedded/core/CanManager.hpp"

ServiceMessage::ServiceMessage(
    std::weak_ptr<ServiceChannel> channel,
    uint32_t generation,
    const CanFrame& request,
    std::chrono::milliseconds retry_interval,
    uint8_t max_retries) noexcept
    : TxMessage(Timestamp::min()),
      channel_(std::move(channel)),
      generation_(generation),
      request_(request),
      retry_interval_(retry_interval),
      max_attempts_(static_cast<uint8_t>(1 + max_retries)) {}

TxResult ServiceMessage::run(Timestamp now) {
  if (!is_active()) {
    return {std::nullopt, false};
  }

  auto ch = channel_.lock();
  if (!ch || !ch->is_generation_waiting(generation_)) {
    return {std::nullopt, false};
  }

  if (attempts_made_ < max_attempts_) {
    ++attempts_made_;
    set_next_tx(now + retry_interval_);
    return {request_, true};
  }

  ch->mark_timed_out(generation_);
  return {std::nullopt, false};
}

ServiceChannel::ServiceChannel(CanDevice& owner, AckMatcher matcher)
    : owner_(owner), matcher_(std::move(matcher)) {}

ServiceStatus ServiceChannel::send(
    const CanFrame& req,
    std::chrono::milliseconds retry_interval,
    uint8_t max_retries,
    AckMatcher matcher) {
  uint32_t generation;
  return start(req, retry_interval, max_retries, generation, std::move(matcher));
}

ServiceResponse ServiceChannel::send_blocking(
    const CanFrame& req,
    std::chrono::milliseconds retry_interval,
    uint8_t max_retries,
    AckMatcher matcher) {
  uint32_t generation;
  const auto start_status =
      start(req, retry_interval, max_retries, generation, std::move(matcher));
  if (start_status != ServiceStatus::STARTED) {
    return {start_status, std::nullopt};
  }

  std::unique_lock<std::mutex> lock(mutex_);
  state_cv_.wait(lock, [this, generation] {
    return generation_.load(std::memory_order_acquire) != generation ||
           state_.load(std::memory_order_acquire) != ServiceState::WAITING;
  });

  if (generation_.load(std::memory_order_relaxed) != generation) {
    return {ServiceStatus::CANCELLED, std::nullopt};
  }

  const auto state = state_.load(std::memory_order_relaxed);
  if (state == ServiceState::TIMEOUT) {
    return {ServiceStatus::TIMEOUT, std::nullopt};
  }
  if (state != ServiceState::RECEIVED) {
    return {ServiceStatus::CANCELLED, std::nullopt};
  }

  auto response = std::move(response_);
  response_.reset();
  state_.store(ServiceState::IDLE, std::memory_order_release);
  return {ServiceStatus::RECEIVED, std::move(response)};
}

ServiceStatus ServiceChannel::start(
    const CanFrame& req,
    std::chrono::milliseconds retry_interval,
    uint8_t max_retries,
    uint32_t& generation,
    AckMatcher matcher) {
  if (!owner_.manager_) {
    return ServiceStatus::UNAVAILABLE;
  }

  std::shared_ptr<ServiceMessage> msg;

  {
    std::lock_guard<std::mutex> lock(mutex_);
    const auto current_state = state_.load(std::memory_order_relaxed);
    if (current_state == ServiceState::WAITING ||
        current_state == ServiceState::RECEIVED) {
      return ServiceStatus::BUSY;
    }

    generation = generation_.fetch_add(1, std::memory_order_acq_rel) + 1;
    msg = std::make_shared<ServiceMessage>(
        weak_from_this(), generation, req, retry_interval, max_retries);
    if (active_msg_) {
      active_msg_->cancel();
    }
    active_msg_ = msg;
    active_matcher_ = matcher ? std::move(matcher) : matcher_;
    response_.reset();
    state_.store(ServiceState::WAITING, std::memory_order_release);
  }

  state_cv_.notify_all();
  owner_.manager_->schedule(std::move(msg));
  return ServiceStatus::STARTED;
}

bool ServiceChannel::try_match_ack(const CanFrame& frame) {
  if (state_.load(std::memory_order_acquire) != ServiceState::WAITING) {
    return false;
  }

  {
    std::lock_guard<std::mutex> lock(mutex_);
    if (state_.load(std::memory_order_relaxed) != ServiceState::WAITING) {
      return false;
    }
    if (!active_matcher_ || !active_matcher_(frame)) {
      return false;
    }

    if (active_msg_) {
      active_msg_->cancel();
      active_msg_.reset();
    }
    active_matcher_ = {};
    response_ = frame;
    state_.store(ServiceState::RECEIVED, std::memory_order_release);
  }

  state_cv_.notify_all();
  return true;
}

bool ServiceChannel::is_generation_waiting(uint32_t gen) const noexcept {
  return state_.load(std::memory_order_acquire) == ServiceState::WAITING &&
         generation_.load(std::memory_order_acquire) == gen;
}

void ServiceChannel::mark_timed_out(uint32_t gen) {
  bool timed_out = false;
  {
    std::lock_guard<std::mutex> lock(mutex_);
    if (generation_.load(std::memory_order_acquire) != gen) {
      return;
    }
    ServiceState expected = ServiceState::WAITING;
    timed_out = state_.compare_exchange_strong(
        expected, ServiceState::TIMEOUT, std::memory_order_acq_rel);
    if (timed_out) {
      active_matcher_ = {};
      active_msg_.reset();
    }
  }
  if (timed_out) {
    state_cv_.notify_all();
  }
}

std::optional<CanFrame> ServiceChannel::take_response() {
  std::lock_guard<std::mutex> lock(mutex_);
  auto out = std::move(response_);
  response_.reset();
  if (state_.load(std::memory_order_relaxed) == ServiceState::RECEIVED) {
    state_.store(ServiceState::IDLE, std::memory_order_release);
  }
  return out;
}

void ServiceChannel::cancel() {
  {
    std::lock_guard<std::mutex> lock(mutex_);
    generation_.fetch_add(1, std::memory_order_acq_rel);
    if (active_msg_) {
      active_msg_->cancel();
      active_msg_.reset();
    }
    active_matcher_ = {};
    state_.store(ServiceState::IDLE, std::memory_order_release);
  }
  state_cv_.notify_all();
}