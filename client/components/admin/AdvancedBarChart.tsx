import React, { useState, useEffect, useRef } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  FiBarChart2,
  FiTrendingUp,
  FiFilter,
  FiDownload,
  FiRefreshCw,
  FiChevronLeft,
  FiChevronRight,
  FiMaximize2,
  FiInfo,
  FiEye,
  FiEyeOff,
} from "react-icons/fi";

interface DataPoint {
  id: string;
  label: string;
  value: number;
  category: string;
  color: string;
  metadata?: {
    percentage?: number;
    change?: number;
    trend?: "up" | "down" | "stable";
  };
}

interface ChartSeries {
  id: string;
  name: string;
  data: DataPoint[];
  color: string;
  visible: boolean;
}

interface AdvancedBarChartProps {
  title?: string;
  series: ChartSeries[];
  categories?: string[];
  timeRange?: string;
  onDataPointClick?: (dataPoint: DataPoint) => void;
  onExport?: () => void;
  className?: string;
}

export const AdvancedBarChart: React.FC<AdvancedBarChartProps> = ({
  title = "Advanced Analytics Dashboard",
  series: initialSeries,
  categories = [],
  timeRange = "This Month",
  onDataPointClick,
  onExport,
  className = "",
}) => {
  const [series, setSeries] = useState<ChartSeries[]>(initialSeries);
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [selectedTimeRange, setSelectedTimeRange] = useState(timeRange);
  const [hoveredDataPoint, setHoveredDataPoint] = useState<DataPoint | null>(
    null,
  );
  const [tooltipPosition, setTooltipPosition] = useState({ x: 0, y: 0 });
  const [chartView, setChartView] = useState<
    "standard" | "stacked" | "grouped"
  >("grouped");
  const [currentPage, setCurrentPage] = useState(0);
  const [isAnimated, setIsAnimated] = useState(true);
  const chartRef = useRef<SVGSVGElement>(null);

  const itemsPerPage = 8;
  const chartWidth = 600;
  const chartHeight = 300;
  const margin = { top: 20, right: 20, bottom: 60, left: 60 };

  // Filter data based on selected category and pagination
  const filteredData = React.useMemo(() => {
    let allData: DataPoint[] = [];

    series.forEach((s) => {
      if (s.visible) {
        const categoryFiltered =
          selectedCategory === "all"
            ? s.data
            : s.data.filter((d) => d.category === selectedCategory);
        allData = [...allData, ...categoryFiltered];
      }
    });

    // Remove duplicates and sort
    const uniqueData = allData.reduce((acc, current) => {
      const existing = acc.find((item) => item.label === current.label);
      if (!existing) {
        acc.push(current);
      } else if (existing.value < current.value) {
        acc[acc.indexOf(existing)] = current;
      }
      return acc;
    }, [] as DataPoint[]);

    return uniqueData.sort((a, b) => b.value - a.value);
  }, [series, selectedCategory]);

  const paginatedData = filteredData.slice(
    currentPage * itemsPerPage,
    (currentPage + 1) * itemsPerPage,
  );

  const maxValue = Math.max(...filteredData.map((d) => d.value));
  const totalPages = Math.ceil(filteredData.length / itemsPerPage);

  // Chart dimensions
  const innerWidth = chartWidth - margin.left - margin.right;
  const innerHeight = chartHeight - margin.top - margin.bottom;
  const barWidth = (innerWidth / Math.max(paginatedData.length, 1)) * 0.8;

  // Toggle series visibility
  const toggleSeries = (seriesId: string) => {
    setSeries((prev) =>
      prev.map((s) => (s.id === seriesId ? { ...s, visible: !s.visible } : s)),
    );
  };

  // Handle mouse events
  const handleMouseMove = (event: React.MouseEvent, dataPoint: DataPoint) => {
    const rect = chartRef.current?.getBoundingClientRect();
    if (rect) {
      setTooltipPosition({
        x: event.clientX - rect.left,
        y: event.clientY - rect.top,
      });
    }
    setHoveredDataPoint(dataPoint);
  };

  const handleMouseLeave = () => {
    setHoveredDataPoint(null);
  };

  // Export functionality
  const handleExport = () => {
    if (onExport) {
      onExport();
    } else {
      // Default export as JSON
      const exportData = {
        title,
        timeRange: selectedTimeRange,
        category: selectedCategory,
        data: filteredData,
        generatedAt: new Date().toISOString(),
      };

      const blob = new Blob([JSON.stringify(exportData, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `chart-data-${Date.now()}.json`;
      a.click();
      URL.revokeObjectURL(url);
    }
  };

  // Refresh data
  const handleRefresh = () => {
    setIsAnimated(false);
    setTimeout(() => setIsAnimated(true), 100);
  };

  return (
    <Card className={`w-full ${className}`}>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center text-lg">
            <FiBarChart2 className="h-5 w-5 mr-2" />
            {title}
          </CardTitle>
          <div className="flex items-center space-x-2">
            <Button
              variant="outline"
              size="sm"
              onClick={handleRefresh}
              className="h-8"
            >
              <FiRefreshCw className="h-4 w-4" />
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={handleExport}
              className="h-8"
            >
              <FiDownload className="h-4 w-4" />
            </Button>
            <Button variant="outline" size="sm" className="h-8">
              <FiMaximize2 className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {/* Controls */}
        <div className="flex flex-wrap items-center gap-4 mt-4">
          <div className="flex items-center space-x-2">
            <FiFilter className="h-4 w-4 text-muted-foreground" />
            <Select
              value={selectedCategory}
              onValueChange={setSelectedCategory}
            >
              <SelectTrigger className="w-[150px] h-8">
                <SelectValue placeholder="Category" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Categories</SelectItem>
                {categories.map((cat) => (
                  <SelectItem key={cat} value={cat}>
                    {cat}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <Select
            value={selectedTimeRange}
            onValueChange={setSelectedTimeRange}
          >
            <SelectTrigger className="w-[120px] h-8">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="Today">Today</SelectItem>
              <SelectItem value="This Week">This Week</SelectItem>
              <SelectItem value="This Month">This Month</SelectItem>
              <SelectItem value="This Quarter">This Quarter</SelectItem>
              <SelectItem value="This Year">This Year</SelectItem>
            </SelectContent>
          </Select>

          <Tabs
            value={chartView}
            onValueChange={(value: any) => setChartView(value)}
          >
            <TabsList className="h-8">
              <TabsTrigger value="grouped" className="text-xs">
                Grouped
              </TabsTrigger>
              <TabsTrigger value="stacked" className="text-xs">
                Stacked
              </TabsTrigger>
              <TabsTrigger value="standard" className="text-xs">
                Standard
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </div>

        {/* Legend */}
        <div className="flex flex-wrap items-center gap-2 mt-3">
          {series.map((s) => (
            <div
              key={s.id}
              className="flex items-center space-x-2 cursor-pointer hover:bg-muted/50 rounded px-2 py-1"
              onClick={() => toggleSeries(s.id)}
            >
              {s.visible ? (
                <FiEye className="h-3 w-3 text-green-600" />
              ) : (
                <FiEyeOff className="h-3 w-3 text-muted-foreground" />
              )}
              <div
                className="w-3 h-3 rounded-full"
                style={{ backgroundColor: s.visible ? s.color : "#ccc" }}
              />
              <span
                className={`text-xs ${s.visible ? "" : "text-muted-foreground line-through"}`}
              >
                {s.name}
              </span>
              <Badge variant="outline" className="text-xs h-5">
                {s.data.length}
              </Badge>
            </div>
          ))}
        </div>
      </CardHeader>

      <CardContent>
        {/* Chart */}
        <div className="relative">
          <svg
            ref={chartRef}
            width={chartWidth}
            height={chartHeight}
            className="border rounded-lg bg-gradient-to-br from-background to-muted/20"
          >
            {/* Grid lines */}
            <g className="grid-lines">
              {[0, 0.25, 0.5, 0.75, 1].map((ratio) => (
                <line
                  key={ratio}
                  x1={margin.left}
                  x2={chartWidth - margin.right}
                  y1={margin.top + ratio * innerHeight}
                  y2={margin.top + ratio * innerHeight}
                  stroke="currentColor"
                  strokeOpacity={0.1}
                  strokeDasharray="2,2"
                />
              ))}
            </g>

            {/* Y-axis labels */}
            <g className="y-axis-labels">
              {[0, 0.25, 0.5, 0.75, 1].map((ratio) => (
                <text
                  key={ratio}
                  x={margin.left - 10}
                  y={margin.top + ratio * innerHeight}
                  textAnchor="end"
                  dominantBaseline="middle"
                  className="fill-muted-foreground text-xs"
                >
                  {Math.round(maxValue * (1 - ratio))}
                </text>
              ))}
            </g>

            {/* Bars */}
            <g className="bars">
              {paginatedData.map((dataPoint, index) => {
                const barHeight = (dataPoint.value / maxValue) * innerHeight;
                const x =
                  margin.left +
                  index * (innerWidth / paginatedData.length) +
                  (innerWidth / paginatedData.length - barWidth) / 2;
                const y = margin.top + innerHeight - barHeight;

                return (
                  <g key={dataPoint.id}>
                    {/* Bar */}
                    <rect
                      x={x}
                      y={isAnimated ? margin.top + innerHeight : y}
                      width={barWidth}
                      height={isAnimated ? 0 : barHeight}
                      fill={dataPoint.color}
                      stroke="white"
                      strokeWidth={2}
                      rx={4}
                      className="cursor-pointer transition-all duration-1000 hover:opacity-80"
                      onMouseMove={(e) => handleMouseMove(e, dataPoint)}
                      onMouseLeave={handleMouseLeave}
                      onClick={() => onDataPointClick?.(dataPoint)}
                      style={{
                        transition: isAnimated ? "all 1s ease-out" : "none",
                        ...(isAnimated && {
                          y: y,
                          height: barHeight,
                        }),
                      }}
                    />

                    {/* Value label on top of bar */}
                    <text
                      x={x + barWidth / 2}
                      y={y - 5}
                      textAnchor="middle"
                      className="fill-foreground text-xs font-medium"
                      opacity={isAnimated ? 0 : 1}
                      style={{
                        transition: "opacity 1s ease-out 0.5s",
                        ...(isAnimated && { opacity: 1 }),
                      }}
                    >
                      {dataPoint.value}
                    </text>

                    {/* Trend indicator */}
                    {dataPoint.metadata?.trend && (
                      <g>
                        <FiTrendingUp
                          x={x + barWidth - 12}
                          y={y + 5}
                          className={`w-3 h-3 ${
                            dataPoint.metadata.trend === "up"
                              ? "text-green-500"
                              : dataPoint.metadata.trend === "down"
                                ? "text-red-500"
                                : "text-yellow-500"
                          }`}
                        />
                      </g>
                    )}
                  </g>
                );
              })}
            </g>

            {/* X-axis labels */}
            <g className="x-axis-labels">
              {paginatedData.map((dataPoint, index) => {
                const x =
                  margin.left +
                  index * (innerWidth / paginatedData.length) +
                  innerWidth / paginatedData.length / 2;
                return (
                  <text
                    key={dataPoint.id}
                    x={x}
                    y={chartHeight - margin.bottom + 15}
                    textAnchor="middle"
                    className="fill-muted-foreground text-xs"
                    style={{
                      maxWidth: barWidth,
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                    }}
                  >
                    {dataPoint.label.length > 8
                      ? `${dataPoint.label.substring(0, 8)}...`
                      : dataPoint.label}
                  </text>
                );
              })}
            </g>
          </svg>

          {/* Tooltip */}
          {hoveredDataPoint && (
            <div
              className="absolute bg-background border shadow-lg rounded-lg p-3 pointer-events-none z-10"
              style={{
                left: tooltipPosition.x + 10,
                top: tooltipPosition.y - 10,
                transform: "translateY(-100%)",
              }}
            >
              <div className="text-sm font-medium">
                {hoveredDataPoint.label}
              </div>
              <div className="text-xs text-muted-foreground">
                Category: {hoveredDataPoint.category}
              </div>
              <div className="text-sm">Value: {hoveredDataPoint.value}</div>
              {hoveredDataPoint.metadata?.percentage && (
                <div className="text-xs">
                  Percentage: {hoveredDataPoint.metadata.percentage}%
                </div>
              )}
              {hoveredDataPoint.metadata?.change && (
                <div
                  className={`text-xs ${hoveredDataPoint.metadata.change > 0 ? "text-green-600" : "text-red-600"}`}
                >
                  Change: {hoveredDataPoint.metadata.change > 0 ? "+" : ""}
                  {hoveredDataPoint.metadata.change}%
                </div>
              )}
            </div>
          )}
        </div>

        {/* Navigation */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between mt-4">
            <div className="flex items-center space-x-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setCurrentPage(Math.max(0, currentPage - 1))}
                disabled={currentPage === 0}
              >
                <FiChevronLeft className="h-4 w-4" />
              </Button>
              <span className="text-sm text-muted-foreground">
                Page {currentPage + 1} of {totalPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  setCurrentPage(Math.min(totalPages - 1, currentPage + 1))
                }
                disabled={currentPage === totalPages - 1}
              >
                <FiChevronRight className="h-4 w-4" />
              </Button>
            </div>

            <div className="flex items-center space-x-2 text-xs text-muted-foreground">
              <FiInfo className="h-3 w-3" />
              <span>
                Showing {paginatedData.length} of {filteredData.length} items
              </span>
            </div>
          </div>
        )}

        {/* Summary Stats */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-6">
          <div className="text-center">
            <div className="text-2xl font-bold text-primary">
              {filteredData.length}
            </div>
            <div className="text-xs text-muted-foreground">Total Items</div>
          </div>
          <div className="text-center">
            <div className="text-2xl font-bold text-green-600">
              {Math.round(filteredData.reduce((sum, d) => sum + d.value, 0))}
            </div>
            <div className="text-xs text-muted-foreground">Total Value</div>
          </div>
          <div className="text-center">
            <div className="text-2xl font-bold text-blue-600">
              {Math.round(
                filteredData.reduce((sum, d) => sum + d.value, 0) /
                  filteredData.length,
              )}
            </div>
            <div className="text-xs text-muted-foreground">Average</div>
          </div>
          <div className="text-center">
            <div className="text-2xl font-bold text-purple-600">
              {Math.max(...filteredData.map((d) => d.value))}
            </div>
            <div className="text-xs text-muted-foreground">Maximum</div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
};

export default AdvancedBarChart;
