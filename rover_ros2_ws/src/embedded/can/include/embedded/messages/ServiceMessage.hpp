#pragma once

#include "embedded/core/CanFrame.hpp"
#include "embedded/core/TxMessage.hpp"

#include <atomic>
#include <chrono>
#include <condition_variable>
#include <cstdint>
#include <functional>
#include <memory>
#include <mutex>
#include <optional>

class CanDevice;
class CanManager;
class ServiceChannel;

enum class ServiceState : uint8_t {
  IDLE,
  WAITING,
  RECEIVED,
  TIMEOUT
};

enum class ServiceStatus : uint8_t {
  STARTED,
  RECEIVED,
  BUSY,
  UNAVAILABLE,
  TIMEOUT,
  CANCELLED
};

struct ServiceResponse {
  ServiceStatus status;
  std::optional<CanFrame> response;
};

class ServiceMessage final : public TxMessage {
public:
  ServiceMessage(
      std::weak_ptr<ServiceChannel> channel,
      uint32_t generation,
      const CanFrame& request,
      std::chrono::milliseconds retry_interval,
      uint8_t max_retries) noexcept;

  TxResult run(Timestamp now) override;

private:
  std::weak_ptr<ServiceChannel> channel_;
  uint32_t generation_;
  CanFrame request_;
  std::chrono::milliseconds retry_interval_;
  uint8_t attempts_made_{0};
  uint8_t max_attempts_;
};

class ServiceChannel : public std::enable_shared_from_this<ServiceChannel> {
public:
  using AckMatcher = std::function<bool(const CanFrame&)>;

  ~ServiceChannel() = default;

  /// @brief Starts a request unless another request or unconsumed response is active.
  /// @return STARTED, BUSY, or UNAVAILABLE if the channel has no manager.
  /// @param matcher Optional matcher for this request; defaults to the channel matcher.
  ServiceStatus send(
      const CanFrame& req,
      std::chrono::milliseconds retry_interval,
      uint8_t max_retries,
      AckMatcher matcher = {});
  /// @brief Sends a request and waits for its matching response or retry timeout.
  /// @return The request outcome and, when RECEIVED, its matching response. BUSY
  /// or UNAVAILABLE are returned immediately without waiting.
  /// @warning Must not be called from a CAN manager worker thread.
  /// @param matcher Optional matcher for this request; defaults to the channel matcher.
  ServiceResponse send_blocking(
      const CanFrame& req,
      std::chrono::milliseconds retry_interval,
      uint8_t max_retries,
      AckMatcher matcher = {});
  std::optional<CanFrame> take_response();
  ServiceState state() const noexcept { return state_.load(std::memory_order_acquire); }

private:
  friend class CanDevice;
  friend class CanManager;
  friend class ServiceMessage;

  ServiceChannel(CanDevice& owner, AckMatcher matcher);
  void cancel();
  ServiceStatus start(
      const CanFrame& req,
      std::chrono::milliseconds retry_interval,
      uint8_t max_retries,
      uint32_t& generation,
      AckMatcher matcher);

  bool try_match_ack(const CanFrame& frame);
  bool is_generation_waiting(uint32_t gen) const noexcept;
  void mark_timed_out(uint32_t gen);

  CanDevice& owner_;
  AckMatcher matcher_;
  AckMatcher active_matcher_;
  std::atomic<ServiceState> state_{ServiceState::IDLE};
  std::atomic<uint32_t> generation_{0};

  std::mutex mutex_;
  std::condition_variable state_cv_;
  std::shared_ptr<ServiceMessage> active_msg_;
  std::optional<CanFrame> response_;
};