import { Card, Col, Row } from 'antd';
import React, { useEffect, useMemo, useState } from 'react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { t } from '../i18n';
import { apiService } from '../services/api';

interface TrendsData {
  timeSeries: Array<{ date: string; value: number; type: string }>;
  summary: { ltr: number; ssf: number; drs: number };
}

const CHART_COLORS = ['#1890ff', '#52c41a', '#722ed1', '#fa8c16', '#eb2f96'];

const Analytics: React.FC = () => {
  const [data, setData] = useState<TrendsData['timeSeries']>([]);
  const [summary, setSummary] = useState<TrendsData['summary']>({ ltr: 0.5, ssf: 0.5, drs: 0.5 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    apiService
      .get<{ success: boolean; data: TrendsData }>('/api/analytics/trends')
      .then((res) => {
        const body = res as { data?: TrendsData };
        const result = body?.data;
        if (cancelled || !result) return;
        setData(result.timeSeries ?? []);
        setSummary(result.summary ?? { ltr: 0.5, ssf: 0.5, drs: 0.5 });
      })
      .catch(() => {
        if (!cancelled) {
          setError(t('error_al_cargar_datos', 'Error al cargar datos'));
          setData([]);
          setSummary({ ltr: 0.5, ssf: 0.5, drs: 0.5 });
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const { chartData, typeKeys } = useMemo(() => {
    const types = [...new Set(data.map((d) => d.type))];
    const byDate = new Map<string, Record<string, string | number>>();
    for (const row of data) {
      if (!byDate.has(row.date)) {
        byDate.set(row.date, { date: row.date });
      }
      const entry = byDate.get(row.date)!;
      entry[row.type] = row.value;
    }
    return {
      chartData: Array.from(byDate.values()).sort((a, b) =>
        String(a.date).localeCompare(String(b.date))
      ),
      typeKeys: types,
    };
  }, [data]);

  return (
    <div>
      <h1 className="text-2xl font-bold mb-6">{t('analisis_de_estabilidad_1')}</h1>

      {error && <div className="mb-4 p-3 bg-red-50 text-red-700 rounded">{error}</div>}

      <Row gutter={[16, 16]}>
        <Col span={24}>
          <Card title="Métricas de Estabilidad" loading={loading}>
            {!loading && data.length > 0 && (
              <ResponsiveContainer width="100%" height={400}>
                <LineChart data={chartData} margin={{ top: 8, right: 16, left: 8, bottom: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="date" name="Fecha" />
                  <YAxis name="Valor" />
                  <Tooltip />
                  <Legend />
                  {typeKeys.map((type, i) => (
                    <Line
                      key={type}
                      type="monotone"
                      dataKey={type}
                      stroke={CHART_COLORS[i % CHART_COLORS.length]}
                      dot={false}
                      connectNulls
                    />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            )}
            {!loading && data.length === 0 && !error && (
              <p className="text-gray-500 text-center py-8">
                {t('sin_datos_periodo', 'Sin datos para el periodo seleccionado')}
              </p>
            )}
          </Card>
        </Col>
      </Row>

      <Row gutter={[16, 16]} className="mt-6">
        <Col xs={24} md={8}>
          <Card title="Load Transfer Ratio (LTR)" loading={loading}>
            <div className="text-center">
              <h3 className="text-3xl font-bold text-blue-600">{summary.ltr.toFixed(2)}</h3>
              <p className="text-gray-500">{t('promedio_ultimos_7_dias')}</p>
            </div>
          </Card>
        </Col>
        <Col xs={24} md={8}>
          <Card title="Static Stability Factor (SSF)" loading={loading}>
            <div className="text-center">
              <h3 className="text-3xl font-bold text-green-600">{summary.ssf.toFixed(2)}</h3>
              <p className="text-gray-500">{t('promedio_ultimos_7_dias_1')}</p>
            </div>
          </Card>
        </Col>
        <Col xs={24} md={8}>
          <Card title="Dynamic Rollover Stability (DRS)" loading={loading}>
            <div className="text-center">
              <h3 className="text-3xl font-bold text-purple-600">{summary.drs.toFixed(2)}</h3>
              <p className="text-gray-500">{t('promedio_ultimos_7_dias_2')}</p>
            </div>
          </Card>
        </Col>
      </Row>
    </div>
  );
};

export default Analytics;
