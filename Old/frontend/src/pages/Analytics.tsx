import { Card, CardContent, CircularProgress, Grid, useMediaQuery, useTheme } from '@mui/material';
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
import { ANALYTICS_ENDPOINTS } from '../config/api';
import { apiService } from '../services/api';

interface TrendsData {
  timeSeries: Array<{ date: string; value: number; type: string }>;
  summary: { ltr: number; ssf: number; drs: number };
}

const CHART_COLORS = ['#1890ff', '#52c41a', '#722ed1', '#fa8c16', '#eb2f96'];

const Analytics: React.FC = () => {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  const isTablet = useMediaQuery(theme.breakpoints.between('md', 'lg'));
  
  const [data, setData] = useState<TrendsData['timeSeries']>([]);
  const [summary, setSummary] = useState<TrendsData['summary']>({ ltr: 0.5, ssf: 0.5, drs: 0.5 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const chartHeight = isMobile ? 250 : isTablet ? 350 : 400;

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    apiService
      .get<{ success: boolean; data: TrendsData }>(ANALYTICS_ENDPOINTS.TRENDS)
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
    <div className="w-full px-2 sm:px-4 lg:px-6">
      <h1 className="text-2xl font-bold mb-6">{t('analisis_de_estabilidad_1')}</h1>

      {error && <div className="mb-4 p-3 bg-red-50 text-red-700 rounded">{error}</div>}

      <Grid container spacing={2}>
        <Grid item xs={12}>
          <Card>
            <CardContent>
              {loading ? (
                <div className="flex justify-center py-8"><CircularProgress /></div>
              ) : (
                <>
                  {data.length > 0 && (
                    <ResponsiveContainer width="100%" height={chartHeight}>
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
                  {data.length === 0 && !error && (
                    <p className="text-gray-500 text-center py-8">
                      {t('sin_datos_periodo', 'Sin datos para el periodo seleccionado')}
                    </p>
                  )}
                </>
              )}
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      <Grid container spacing={2} className="mt-6">
        <Grid item xs={12} md={4}>
          <Card>
            <CardContent>
              {loading ? (
                <div className="flex justify-center py-4"><CircularProgress /></div>
              ) : (
                <div className="text-center">
                  <h3 className="text-3xl font-bold text-blue-600">{summary.ltr.toFixed(2)}</h3>
                  <p className="text-gray-500">{t('promedio_ultimos_7_dias')}</p>
                </div>
              )}
            </CardContent>
          </Card>
        </Grid>
        <Grid item xs={12} md={4}>
          <Card>
            <CardContent>
              {loading ? (
                <div className="flex justify-center py-4"><CircularProgress /></div>
              ) : (
                <div className="text-center">
                  <h3 className="text-3xl font-bold text-green-600">{summary.ssf.toFixed(2)}</h3>
                  <p className="text-gray-500">{t('promedio_ultimos_7_dias_1')}</p>
                </div>
              )}
            </CardContent>
          </Card>
        </Grid>
        <Grid item xs={12} md={4}>
          <Card>
            <CardContent>
              {loading ? (
                <div className="flex justify-center py-4"><CircularProgress /></div>
              ) : (
                <div className="text-center">
                  <h3 className="text-3xl font-bold text-purple-600">{summary.drs.toFixed(2)}</h3>
                  <p className="text-gray-500">{t('promedio_ultimos_7_dias_2')}</p>
                </div>
              )}
            </CardContent>
          </Card>
        </Grid>
      </Grid>
    </div>
  );
};

export default Analytics;
