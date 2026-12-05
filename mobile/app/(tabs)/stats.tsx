import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useColors } from '@/src/hooks/useColors';
import { useSmartHome } from '@/src/store/SmartHomeContext';
import { FireAlertBanner } from '@/src/shared/components/FireAlertBanner';
import {
  HumidityDialGauge,
  SmokeGasGauge,
  ThermometerGauge,
} from '@/src/shared/components/SensorGauges';

type ChartMetric = 'temperature' | 'humidity' | 'smokeLevel' | 'gasLevel';

export default function StatsScreen() {
  const colors = useColors();
  const { sensors, telemetryHistory } = useSmartHome();
  const [metric, setMetric] = useState<ChartMetric>('temperature');

  const recentPoints = useMemo(() => telemetryHistory.slice(-8), [telemetryHistory]);

  const maxValue = useMemo(() => {
    const vals = recentPoints.map((p) => Number(p[metric] ?? 0));
    return Math.max(1, ...vals, metric === 'humidity' ? 100 : metric === 'temperature' ? 40 : 50);
  }, [metric, recentPoints]);

  return (
    <View style={[styles.safe, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <FireAlertBanner />

        {/* Live Graphical Instruments */}
        <View style={{ flexDirection: 'row', gap: 10, marginBottom: 12 }}>
          <ThermometerGauge
            temperature={sensors.temperature}
            fireAlertActive={sensors.fireAlertActive}
            compact
          />
          <HumidityDialGauge humidity={sensors.humidity} compact />
        </View>
        <SmokeGasGauge
          smokeLevel={sensors.smokeLevel}
          gasLevel={sensors.gasLevel}
          alarmState={sensors.alarmState}
          warmupRemainingSec={sensors.warmupRemainingSec}
          sensorFault={sensors.sensorFault}
          flameDetected={sensors.flameDetected}
          fireAlertActive={sensors.fireAlertActive}
        />

        {/* Metric Switcher + Oklahome Bar Chart */}
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={styles.metricTabs}>
            {(
              [
                { key: 'temperature', label: 'Nhiệt độ' },
                { key: 'humidity', label: 'Độ ẩm' },
                { key: 'smokeLevel', label: 'Khói (0–500)' },
                { key: 'gasLevel', label: 'Gas (0–500)' },
              ] as const
            ).map((item) => {
              const active = metric === item.key;
              return (
                <TouchableOpacity
                  key={item.key}
                  onPress={() => setMetric(item.key)}
                  style={[
                    styles.metricChip,
                    {
                      backgroundColor: active ? colors.primary : colors.surfaceAlt,
                    },
                  ]}
                >
                  <Text style={[styles.metricChipText, { color: active ? '#FFFFFF' : colors.textMuted }]}>
                    {item.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <View style={styles.barsArea}>
            {recentPoints.map((pt, index) => {
              const val = Number(pt[metric] ?? 0);
              const isLatest = index === recentPoints.length - 1;
              const barHeight = Math.max(18, Math.round((val / maxValue) * 140));
              const timeLabel = new Date(pt.timestamp).toLocaleTimeString('vi-VN', {
                hour: '2-digit',
                minute: '2-digit',
              });

              return (
                <View key={pt.timestamp + index} style={styles.barCol}>
                  {isLatest && (
                    <View style={[styles.valueTag, { backgroundColor: colors.navy }]}>
                      <Text style={styles.valueTagText}>
                        {metric === 'smokeLevel' ? val : val.toFixed(1)}
                      </Text>
                    </View>
                  )}
                  <View
                    style={[
                      styles.bar,
                      {
                        height: barHeight,
                        backgroundColor: isLatest
                          ? sensors.fireAlertActive
                            ? colors.error
                            : colors.primary
                          : colors.border,
                      },
                    ]}
                  />
                  <Text style={[styles.barLabel, { color: colors.textMuted }]}>{timeLabel}</Text>
                </View>
              );
            })}
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  content: { padding: 18, paddingBottom: 32 },
  headerTitle: { fontSize: 22, fontWeight: '800', marginBottom: 14 },
  card: {
    borderRadius: 22,
    padding: 18,
    borderWidth: 1,
    marginBottom: 14,
  },
  consumeTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  consumeLabel: { fontSize: 13 },
  consumeHero: { fontSize: 28, fontWeight: '800', marginTop: 4 },
  plugIcon: {
    width: 52,
    height: 52,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  consumeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  miniLabel: { fontSize: 11, marginBottom: 2 },
  miniValue: { fontSize: 15, fontWeight: '700' },
  metricTabs: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 18,
  },
  metricChip: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 12,
    alignItems: 'center',
  },
  metricChipText: { fontSize: 12, fontWeight: '700' },
  barsArea: {
    height: 195,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    paddingTop: 26,
  },
  barCol: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  valueTag: {
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 8,
    marginBottom: 6,
  },
  valueTagText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
  },
  bar: {
    width: 22,
    borderRadius: 8,
  },
  barLabel: {
    fontSize: 10,
    marginTop: 6,
  },
});
