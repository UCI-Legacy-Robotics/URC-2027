import type { StatusTone } from '@renderer/components/ui/StatusPill'
import type {
  MotorCanState,
  MotorControlMode,
  MotorError,
  MotorState,
  MotorWarning,
  Wheel,
  WheelName
} from '@renderer/data/telemetryTypes'

/** Provisional, from `wheel_radius` in rover_ros2_ws/src/drive/ros2_control_drive/config/rover_controllers.yaml. */
export const wheelRadiusM = 0.115

/** Wheel speed limit, rad/s: the velocity command interfaces' max in ros2_control.xacro. */
const maxWheelRadS = 10

/** Where each gauge in the details modal is full. */
export const fullScale = {
  wheelRadS: maxWheelRadS,
  speedMS: maxWheelRadS * wheelRadiusM,
  /** Placeholder until the motors' and Roboclaw's current limits are known. */
  currentA: 20,
  /** Placeholder until the Roboclaw's temperature limit is known. */
  tempC: 100
}

export const wheelLabels: Record<WheelName, { short: string; long: string }> = {
  leftFront: { short: 'LF', long: 'Left front' },
  rightFront: { short: 'RF', long: 'Right front' },
  leftMiddle: { short: 'LM', long: 'Left middle' },
  rightMiddle: { short: 'RM', long: 'Right middle' },
  leftBack: { short: 'LB', long: 'Left back' },
  rightBack: { short: 'RB', long: 'Right back' }
}

export const errorLabels: Record<MotorError, string> = {
  estop: 'E-stop',
  overTemp: 'Over temperature',
  logicBattHigh: 'Logic battery high',
  logicBattLow: 'Logic battery low',
  motor: 'Motor fault',
  motorSpeed: 'Speed error',
  motorPosition: 'Position error',
  motorCurrent: 'Current error'
}

export const warningLabels: Record<MotorWarning, string> = {
  overCurrent: 'Over current',
  mainBattHigh: 'Main battery high',
  mainBattLow: 'Main battery low',
  temp: 'Temperature',
  idle: 'Idle',
  reset: 'Reset',
  overRegen: 'Over regen'
}

export const motorStateLabels: Record<MotorState, string> = {
  disabled: 'Disabled',
  enabled: 'Enabled',
  estop: 'E-stop',
  fault: 'Fault'
}

export const motorStateTones: Record<MotorState, StatusTone> = {
  disabled: 'neutral',
  enabled: 'ok',
  estop: 'fault',
  fault: 'fault'
}

export const controlModeLabels: Record<MotorControlMode, string> = {
  none: 'None',
  dutyCycle: 'Duty cycle',
  current: 'Current',
  velocity: 'Velocity',
  position: 'Position'
}

export const canStateLabels: Record<MotorCanState, string> = {
  normal: 'Normal',
  softBlock: 'Soft block',
  hardBlock: 'Hard block'
}

export const canStateTones: Record<MotorCanState, StatusTone> = {
  normal: 'ok',
  softBlock: 'caution',
  hardBlock: 'fault'
}

/** Ground speed the wheel would drive at without slip, m/s. */
export function groundSpeed(wheel: Wheel): number | null {
  return wheel.velocityRadS === null ? null : wheel.velocityRadS * wheelRadiusM
}

/** Idle is set whenever the motor isn't being driven, so it isn't worth drawing attention to. */
function attentionWarnings(wheel: Wheel): MotorWarning[] {
  return (wheel.warnings ?? []).filter((warning) => warning !== 'idle')
}

/** The wheel's one pill, most urgent first. */
export function wheelPill(wheel: Wheel | undefined): { label: string; tone: StatusTone } {
  if (!wheel?.reporting) return { label: 'No status', tone: 'neutral' }
  if (wheel.motorState === 'estop') return { label: 'E-stop', tone: 'fault' }
  if (wheel.motorState === 'fault') return { label: 'Fault', tone: 'fault' }
  if (wheel.errors?.length) return { label: 'Error', tone: 'fault' }
  if (wheel.canState === 'hardBlock') return { label: 'CAN lost', tone: 'fault' }
  if (wheel.canState === 'softBlock') return { label: 'CAN slow', tone: 'caution' }
  if (attentionWarnings(wheel).length) return { label: 'Warning', tone: 'caution' }
  if (wheel.motorState === 'disabled') return { label: 'Off', tone: 'neutral' }
  return { label: 'OK', tone: 'ok' }
}

/** Current is amber or red only when the controller itself flags it. */
export function currentTone(wheel: Wheel): StatusTone {
  if (wheel.errors?.includes('motorCurrent')) return 'fault'
  if (wheel.warnings?.includes('overCurrent')) return 'caution'
  return 'neutral'
}

/** Temperature is amber or red only when the controller itself flags it. */
export function tempTone(wheel: Wheel): StatusTone {
  if (wheel.errors?.includes('overTemp')) return 'fault'
  if (wheel.warnings?.includes('temp')) return 'caution'
  return 'neutral'
}
