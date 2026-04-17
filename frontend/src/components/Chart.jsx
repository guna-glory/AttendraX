import React from 'react'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Cell,
  Legend,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { useSettings } from '../settings/SettingsContext.jsx'

function defaultFormatX(value) {
  if (typeof value !== 'string') return String(value)
  // YYYY-MM-DD -> MM-DD
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value.slice(5)
  return value
}

export default function Chart({
  title = 'Chart',
  kind = 'line',
  data = [],
  xKey = 'x',
  yKey = 'y',
  yDomain,
  height = 260,
  formatX = defaultFormatX,
  formatTooltipLabel,
  xTickAngle = 0,
  forceShow = false,
}) {
  const settingsCtx = useSettings()
  const showCharts = settingsCtx?.showCharts !== false
  
  // Only hide if explicitly disabled (false) AND not forced to show
  if (showCharts === false && !forceShow) return null

  const domain = yDomain ?? [0, 100]
  const hasTiltedXTicks = Number(xTickAngle) !== 0
  const cartesianMargin = {
    top: 10,
    right: 12,
    bottom: hasTiltedXTicks ? 42 : 8,
    left: 0,
  }

  const tooltipLabelFormatter =
    typeof formatTooltipLabel === 'function'
      ? formatTooltipLabel
      : (label) => {
          if (label == null) return ''
          return String(label)
        }

  const customTooltipContent = ({ active, payload }) => {
    if (!active || !payload || !payload[0]) return null
    const item = payload[0].payload
    const displayName = item.fullName || item[xKey] || ''
    const value = payload[0].value
    return (
      <div className="bg-gray-900 dark:bg-white text-white dark:text-gray-900 px-4 py-2 rounded-lg shadow-xl text-xs font-semibold border border-gray-700 dark:border-gray-200">
        <p>{displayName}</p>
        <p className="font-bold text-sm">{value}%</p>
      </div>
    )
  }

  function pieLabel({ cx, cy, midAngle, innerRadius, outerRadius, percent, name }) {
    const radius = innerRadius + (outerRadius - innerRadius) * 0.5
    const x = cx + radius * Math.cos(-midAngle * Math.PI / 180)
    const y = cy + radius * Math.sin(-midAngle * Math.PI / 180)
    const p = typeof percent === 'number' ? Math.round(percent * 100) : null
    
    return (
      <text 
        x={x} 
        y={y} 
        fill="white" 
        textAnchor={x > cx ? 'start' : 'end'} 
        dominantBaseline="central"
        fontSize="12"
        fontWeight="bold"
        style={{ textShadow: '0 0 3px rgba(0,0,0,0.7)', filter: 'drop-shadow(1px 1px 2px rgba(0,0,0,0.8))' }}
      >
        {p != null ? `${p}%` : ''}
      </text>
    )
  }

  return (
    <div className={title ? "rounded-xl border border-border bg-surface p-5 shadow-card" : "w-full h-full"}>
      {title && <div className="text-sm font-semibold text-fg">{title}</div>}

      <div className={title ? "mt-4" : ""} style={{ height }}>
        {Array.isArray(data) && data.length > 0 ? (
          <ResponsiveContainer width="100%" height="100%">
            {kind === 'pie' ? (
              <PieChart>
                <Tooltip content={customTooltipContent} />
                <Legend 
                  verticalAlign="bottom" 
                  height={36}
                  wrapperStyle={{ paddingTop: '20px' }}
                  iconType="circle"
                />
                <Pie
                  data={data}
                  dataKey={yKey}
                  nameKey={xKey}
                  innerRadius={60}
                  outerRadius={90}
                  paddingAngle={2}
                  label={pieLabel}
                  labelLine={false}
                >
                  {data.map((_, idx) => {
                    const colors = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#06b6d4', '#14b8a6']
                    return <Cell key={`cell_${idx}`} fill={colors[idx % colors.length]} />
                  })}
                </Pie>
              </PieChart>
            ) : kind === 'bar' ? (
              <BarChart data={data} margin={cartesianMargin}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#475569" />
                <XAxis
                  dataKey={xKey}
                  tickFormatter={formatX}
                  angle={xTickAngle}
                  textAnchor={hasTiltedXTicks ? 'end' : 'middle'}
                  height={hasTiltedXTicks ? 84 : undefined}
                  interval={0}
                  tickMargin={12}
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#9ca3af', fontSize: 12 }}
                />
                <YAxis domain={domain} axisLine={false} tickLine={false} tick={{ fill: '#9ca3af', fontSize: 12 }} />
                <Tooltip content={customTooltipContent} />
                <Bar dataKey={yKey} fill="#3b82f6" radius={[4, 4, 0, 0]} />
              </BarChart>
            ) : kind === 'area' ? (
              <AreaChart data={data} margin={cartesianMargin}>
                <defs>
                  <linearGradient id="colorArea" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.4}/>
                    <stop offset="95%" stopColor="#3b82f6" stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#475569" />
                <XAxis
                  dataKey={xKey}
                  tickFormatter={formatX}
                  angle={xTickAngle}
                  textAnchor={hasTiltedXTicks ? 'end' : 'middle'}
                  height={hasTiltedXTicks ? 84 : undefined}
                  interval={0}
                  tickMargin={12}
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#9ca3af', fontSize: 12 }}
                />
                <YAxis domain={domain} axisLine={false} tickLine={false} tick={{ fill: '#9ca3af', fontSize: 12 }} />
                <Tooltip labelFormatter={tooltipLabelFormatter} />
                <Area type="monotone" dataKey={yKey} stroke="#3b82f6" strokeWidth={2} fillOpacity={1} fill="url(#colorArea)" />
              </AreaChart>
            ) : (
              <LineChart data={data} margin={cartesianMargin}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#475569" />
                <XAxis
                  dataKey={xKey}
                  tickFormatter={formatX}
                  angle={xTickAngle}
                  textAnchor={hasTiltedXTicks ? 'end' : 'middle'}
                  height={hasTiltedXTicks ? 84 : undefined}
                  interval={0}
                  tickMargin={12}
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#9ca3af', fontSize: 12 }}
                />
                <YAxis domain={domain} axisLine={false} tickLine={false} tick={{ fill: '#9ca3af', fontSize: 12 }} />
                <Tooltip labelFormatter={tooltipLabelFormatter} />
                <Line type="monotone" dataKey={yKey} stroke="#3b82f6" strokeWidth={2} dot={{ r: 4, fill: '#fff', strokeWidth: 2 }} />
              </LineChart>
            )}
          </ResponsiveContainer>
        ) : (
          <div className="h-full flex items-center justify-center text-sm text-muted">No data</div>
        )}
      </div>
    </div>
  )
}

