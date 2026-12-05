import { createMockSnapshot, DEMO_USER } from '@/src/services/mockData';

describe('SmartHome mockData', () => {
  it('provides demo customer account', () => {
    expect(DEMO_USER.email).toBe('demo@smarthome.vn');
    expect(DEMO_USER.smsEnabled).toBe(true);
    expect(DEMO_USER.emailEnabled).toBe(true);
  });

  it('creates BKIT-ARM4 compliant devices, door lock, sensors, and telemetry history', () => {
    const snap = createMockSnapshot();
    expect(snap.devices.length).toBeGreaterThanOrEqual(2);
    expect(snap.devices.some((d) => d.gpioPin?.includes('PD2'))).toBe(true);
    expect(snap.devices.some((d) => d.gpioPin?.includes('PF11'))).toBe(true);
    expect(snap.doorLock.isLocked).toBe(true);
    expect(snap.doorLock.doorState).toBe('IDLE');
    expect(snap.doorLock.pulseSeconds).toBe(3);
    expect(snap.doorLock.pinLength).toBe(4);
    expect(snap.sensors.fireAlertActive).toBe(false);
    expect(snap.sensors.alarmState).toBe('SAFE');
    expect(snap.sensors.temperature).toBeGreaterThan(15);
    expect(snap.sensors.humidity).toBeGreaterThan(20);
    expect(snap.sensors.gasLevel).toBeGreaterThanOrEqual(0);
    expect(snap.sensors.smokeLevel).toBeGreaterThanOrEqual(0);
    expect(snap.telemetryHistory.length).toBe(12);
    expect(snap.hardware?.boardType).toContain('STM32F407');
    expect(snap.widgets?.length).toBeGreaterThanOrEqual(6);
    expect(snap.automationRules?.length).toBeGreaterThanOrEqual(4);
  });
});
