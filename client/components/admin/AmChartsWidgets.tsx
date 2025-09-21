import React, { useEffect, useRef } from "react";
import * as am5 from "@amcharts/amcharts5";
import * as am5xy from "@amcharts/amcharts5/xy";
import * as am5percent from "@amcharts/amcharts5/percent";
import * as am5radar from "@amcharts/amcharts5/radar";
import am5themes_Animated from "@amcharts/amcharts5/themes/Animated";

// Shared helper to create root and dispose safely
function useAm5Chart(setup: (root: am5.Root) => void, deps: React.DependencyList) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!containerRef.current) return;
    const root = am5.Root.new(containerRef.current);
    root.setThemes([am5themes_Animated.new(root)]);

    try {
      setup(root);
    } catch (e) {
      console.warn("amCharts setup error", e);
    }

    return () => {
      root.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return containerRef;
}

export function PieChartWithLegend({
  data,
  height = 500,
  categoryField,
  valueField,
  colors,
}: {
  data: any[];
  height?: number | string;
  categoryField: string;
  valueField: string;
  colors?: string[];
}) {
  const ref = useAm5Chart((root) => {
    const chart = root.container.children.push(
      am5percent.PieChart.new(root, {
        layout: root.verticalLayout,
        innerRadius: am5.percent(0),
      }),
    );

    const series = chart.series.push(
      am5percent.PieSeries.new(root, {
        name: "Series",
        categoryField,
        valueField,
      }),
    );

    if (colors && colors.length) {
      series.set("colors", am5.ColorSet.new(root, { colors: colors.map((c) => am5.color(c)) }));
    }

    series.data.setAll(data);

    const legend = chart.children.push(
      am5.Legend.new(root, {
        centerX: am5.p50,
        x: am5.p50,
        marginTop: 16,
        marginBottom: 16,
      }),
    );
    legend.data.setAll(series.dataItems);
  }, [JSON.stringify(data), categoryField, valueField, JSON.stringify(colors)]);

  return <div ref={ref} style={{ width: "100%", height }} />;
}

export function ColumnChartRotatedLabels({
  data,
  height = 500,
  categoryField,
  valueField,
  colors,
  rotate = -45,
}: {
  data: any[];
  height?: number | string;
  categoryField: string;
  valueField: string;
  colors?: string[];
  rotate?: number;
}) {
  const ref = useAm5Chart((root) => {
    const chart = root.container.children.push(
      am5xy.XYChart.new(root, {
        panX: false,
        panY: false,
        layout: root.verticalLayout,
      }),
    );

    const xAxis = chart.xAxes.push(
      am5xy.CategoryAxis.new(root, {
        categoryField,
        renderer: am5xy.AxisRendererX.new(root, {
          minGridDistance: 20,
          cellStartLocation: 0.1,
          cellEndLocation: 0.9,
        }),
      }),
    );
    xAxis.data.setAll(data);
    xAxis.get("renderer").labels.template.setAll({ rotation: rotate, centerY: am5.p50, centerX: am5.p50 });

    const yAxis = chart.yAxes.push(
      am5xy.ValueAxis.new(root, {
        renderer: am5xy.AxisRendererY.new(root, {}),
      }),
    );

    const series = chart.series.push(
      am5xy.ColumnSeries.new(root, {
        name: "Series",
        xAxis,
        yAxis,
        categoryXField: categoryField,
        valueYField: valueField,
        sequencedInterpolation: true,
      }),
    );

    if (colors && colors.length) {
      series.set("colors", am5.ColorSet.new(root, { colors: colors.map((c) => am5.color(c)) }));
    }

    series.columns.template.setAll({ tooltipText: `{${categoryField}}: {${valueField}}` });
    series.data.setAll(data);
  }, [JSON.stringify(data), categoryField, valueField, JSON.stringify(colors), rotate]);

  return <div ref={ref} style={{ width: "100%", height }} />;
}

export function VariableRadiusPie({
  data,
  height = 500,
  categoryField,
  valueField,
  radiusField,
  maxRadiusPercent = 90,
}: {
  data: any[];
  height?: number | string;
  categoryField: string;
  valueField: string;
  radiusField: string;
  maxRadiusPercent?: number;
}) {
  const ref = useAm5Chart((root) => {
    const chart = root.container.children.push(
      am5percent.PieChart.new(root, {
        layout: root.verticalLayout,
      }),
    );

    // Prevent clipping of slices that extend beyond default mask
    chart.seriesContainer.set("mask", undefined as any);
    chart.setAll({ paddingTop: 0, paddingRight: 0, paddingBottom: 0, paddingLeft: 0 });

    const series = chart.series.push(
      am5percent.PieSeries.new(root, {
        name: "Series",
        categoryField,
        valueField,
        radiusValueField: radiusField,
      }),
    );

    // Keep pie within container bounds
    series.set("radius", am5.percent(Math.max(50, Math.min(95, maxRadiusPercent))));

    series.slices.template.setAll({ tooltipText: `{${categoryField}}: {${valueField}}` });
    series.data.setAll(data);

    chart.children.push(am5.Legend.new(root, { centerX: am5.p50, x: am5.p50 }));
  }, [JSON.stringify(data), categoryField, valueField, radiusField, maxRadiusPercent]);

  return <div ref={ref} style={{ width: "100%", height }} />;
}

export function ZoomableRadar({
  data,
  height = 500,
  categoryField,
  valueFields,
  colors,
}: {
  data: any[];
  height?: number | string;
  categoryField: string;
  valueFields: { key: string; name: string }[];
  colors?: string[];
}) {
  const ref = useAm5Chart((root) => {
    const chart = root.container.children.push(
      am5radar.RadarChart.new(root, {
        startAngle: -90,
        endAngle: 270,
        wheelY: "zoomX",
        panX: true,
        panY: false,
      }),
    );

    const xAxis = chart.xAxes.push(
      am5xy.CategoryAxis.new(root, {
        categoryField,
        renderer: am5xy.AxisRendererCircular.new(root, { minGridDistance: 20 }),
      }),
    );
    xAxis.data.setAll(data);

    const yAxis = chart.yAxes.push(
      am5xy.ValueAxis.new(root, {
        renderer: am5xy.AxisRendererRadial.new(root, {}),
        min: 0,
      }),
    );

    const colorSet = colors && colors.length ? am5.ColorSet.new(root, { colors: colors.map((c) => am5.color(c)) }) : undefined;

    valueFields.forEach((vf, idx) => {
      const series = chart.series.push(
        am5radar.RadarLineSeries.new(root, {
          name: vf.name,
          xAxis,
          yAxis,
          valueYField: vf.key,
          categoryXField: categoryField,
        }),
      );
      if (colorSet) series.set("stroke", colorSet.getIndex(idx));
      series.strokes.template.setAll({ strokeWidth: 2 });
      series.bullets.push(() => {
        return am5.Bullet.new(root, {
          sprite: am5.Circle.new(root, { radius: 3, fill: series.get("stroke") as any }),
        });
      });
      series.data.setAll(data);
    });

    chart.children.push(am5.Legend.new(root, { centerX: am5.p50, x: am5.p50 }));
  }, [JSON.stringify(data), categoryField, JSON.stringify(valueFields), JSON.stringify(colors)]);

  return <div ref={ref} style={{ width: "100%", height }} />;
}

export function DurationOnValueAxisLine({
  data,
  height = 400,
  categoryField,
  valueField,
  baseUnit = "second",
}: {
  data: any[];
  height?: number | string;
  categoryField: string;
  valueField: string;
  baseUnit?: "millisecond" | "second" | "minute" | "hour";
}) {
  const ref = useAm5Chart((root) => {
    const chart = root.container.children.push(
      am5xy.XYChart.new(root, {
        panX: true,
        panY: false,
        wheelX: "panX",
        wheelY: "zoomX",
      }),
    );

    const xAxis = chart.xAxes.push(
      am5xy.CategoryAxis.new(root, {
        categoryField,
        renderer: am5xy.AxisRendererX.new(root, { minGridDistance: 30 }),
      }),
    );
    xAxis.data.setAll(data);

    const yAxis = chart.yAxes.push(
      am5xy.DurationAxis.new(root, {
        baseUnit,
        renderer: am5xy.AxisRendererY.new(root, {}),
      }),
    );

    const series = chart.series.push(
      am5xy.LineSeries.new(root, {
        name: "Series",
        xAxis,
        yAxis,
        valueYField: valueField,
        categoryXField: categoryField,
      }),
    );
    series.strokes.template.setAll({ strokeWidth: 2 });
    series.data.setAll(data);
  }, [JSON.stringify(data), categoryField, valueField, baseUnit]);

  return <div ref={ref} style={{ width: "100%", height }} />;
}

export function MultiLineChart({
  data,
  height = 400,
  categoryField,
  series,
  colors,
}: {
  data: any[];
  height?: number | string;
  categoryField: string;
  series: { key: string; name: string }[];
  colors?: string[];
}) {
  const ref = useAm5Chart((root) => {
    const chart = root.container.children.push(
      am5xy.XYChart.new(root, {
        panX: true,
        panY: false,
        wheelX: "panX",
        wheelY: "zoomX",
      }),
    );

    const xAxis = chart.xAxes.push(
      am5xy.CategoryAxis.new(root, {
        categoryField,
        renderer: am5xy.AxisRendererX.new(root, { minGridDistance: 30 }),
      }),
    );
    xAxis.data.setAll(data);

    const yAxis = chart.yAxes.push(
      am5xy.ValueAxis.new(root, {
        renderer: am5xy.AxisRendererY.new(root, {}),
        min: 0,
      }),
    );

    const colorSet = colors && colors.length ? am5.ColorSet.new(root, { colors: colors.map((c) => am5.color(c)) }) : am5.ColorSet.new(root, {});

    series.forEach((s, idx) => {
      const srs = chart.series.push(
        am5xy.LineSeries.new(root, {
          name: s.name,
          xAxis,
          yAxis,
          valueYField: s.key,
          categoryXField: categoryField,
        }),
      );
      srs.strokes.template.setAll({ strokeWidth: 2, stroke: colorSet.getIndex(idx) });
      srs.bullets.push(() => {
        return am5.Bullet.new(root, {
          sprite: am5.Circle.new(root, { radius: 3, fill: srs.get("stroke") as any }),
        });
      });
      srs.data.setAll(data);
    });

    chart.children.push(am5.Legend.new(root, { centerX: am5.p50, x: am5.p50 }));
  }, [JSON.stringify(data), categoryField, JSON.stringify(series), JSON.stringify(colors)]);

  return <div ref={ref} style={{ width: "100%", height }} />;
}

export function StackedAreaChart({
  data,
  height = 400,
  categoryField,
  series,
  colors,
}: {
  data: any[];
  height?: number | string;
  categoryField: string;
  series: { key: string; name: string }[];
  colors?: string[];
}) {
  const ref = useAm5Chart((root) => {
    const chart = root.container.children.push(
      am5xy.XYChart.new(root, {
        panX: true,
        panY: false,
        wheelX: "panX",
        wheelY: "zoomX",
      }),
    );

    const xAxis = chart.xAxes.push(
      am5xy.CategoryAxis.new(root, {
        categoryField,
        renderer: am5xy.AxisRendererX.new(root, { minGridDistance: 30 }),
      }),
    );
    xAxis.data.setAll(data);

    const yAxis = chart.yAxes.push(
      am5xy.ValueAxis.new(root, {
        renderer: am5xy.AxisRendererY.new(root, {}),
        min: 0,
      }),
    );

    const colorSet = colors && colors.length ? am5.ColorSet.new(root, { colors: colors.map((c) => am5.color(c)) }) : am5.ColorSet.new(root, {});

    series.forEach((s, idx) => {
      const srs = chart.series.push(
        am5xy.LineSeries.new(root, {
          name: s.name,
          xAxis,
          yAxis,
          valueYField: s.key,
          categoryXField: categoryField,
          stacked: true,
        }),
      );
      srs.strokes.template.setAll({ strokeWidth: 2, stroke: colorSet.getIndex(idx) });
      srs.fills.template.setAll({ fillOpacity: 0.25, fill: colorSet.getIndex(idx) });
      srs.data.setAll(data);
    });

    chart.children.push(am5.Legend.new(root, { centerX: am5.p50, x: am5.p50 }));
  }, [JSON.stringify(data), categoryField, JSON.stringify(series), JSON.stringify(colors)]);

  return <div ref={ref} style={{ width: "100%", height }} />;
}

export function BasicBarChart({
  data,
  height = 400,
  categoryField,
  valueField,
  colors,
}: {
  data: any[];
  height?: number | string;
  categoryField: string;
  valueField: string;
  colors?: string[];
}) {
  const ref = useAm5Chart((root) => {
    const chart = root.container.children.push(
      am5xy.XYChart.new(root, {
        panX: false,
        panY: false,
        layout: root.verticalLayout,
      }),
    );

    const xAxis = chart.xAxes.push(
      am5xy.CategoryAxis.new(root, {
        categoryField,
        renderer: am5xy.AxisRendererX.new(root, { minGridDistance: 20 }),
      }),
    );
    xAxis.data.setAll(data);

    const yAxis = chart.yAxes.push(
      am5xy.ValueAxis.new(root, { renderer: am5xy.AxisRendererY.new(root, {}) }),
    );

    const series = chart.series.push(
      am5xy.ColumnSeries.new(root, {
        name: "Series",
        xAxis,
        yAxis,
        categoryXField: categoryField,
        valueYField: valueField,
      }),
    );

    if (colors && colors.length) {
      series.set("colors", am5.ColorSet.new(root, { colors: colors.map((c) => am5.color(c)) }));
    }

    series.columns.template.setAll({ tooltipText: `{${categoryField}}: {${valueField}}` });
    series.data.setAll(data);
  }, [JSON.stringify(data), categoryField, valueField, JSON.stringify(colors)]);

  return <div ref={ref} style={{ width: "100%", height }} />;
}

export function ActivityHeatmapChart({
  data,
  height = 220,
  dayField = "day",
  hourField = "hour",
  valueField = "value",
}: {
  data: { [k: string]: any }[];
  height?: number | string;
  dayField?: string;
  hourField?: string;
  valueField?: string;
}) {
  const ref = useAm5Chart((root) => {
    const chart = root.container.children.push(
      am5xy.XYChart.new(root, {
        layout: root.verticalLayout,
        panX: false,
        panY: false,
      }),
    );

    const yAxis = chart.yAxes.push(
      am5xy.CategoryAxis.new(root, {
        categoryField: dayField,
        renderer: am5xy.AxisRendererY.new(root, { inversed: true }),
      }),
    );

    const xAxis = chart.xAxes.push(
      am5xy.CategoryAxis.new(root, {
        categoryField: hourField,
        renderer: am5xy.AxisRendererX.new(root, {}),
      }),
    );

    const days = Array.from(new Set(data.map((d) => d[dayField]))).map((d) => ({ [dayField]: d }));
    const hours = Array.from(new Set(data.map((d) => d[hourField]))).map((d) => ({ [hourField]: d }));
    yAxis.data.setAll(days);
    xAxis.data.setAll(hours);

    const series = chart.series.push(
      am5xy.ColumnSeries.new(root, {
        name: "Heatmap",
        xAxis,
        yAxis,
        valueField: valueField,
        categoryXField: hourField,
        categoryYField: dayField,
        clustered: false,
        tooltip: am5.Tooltip.new(root, { labelText: `{${hourField}}:00 - {${valueField}} activities` }),
      }),
    );

    series.columns.template.setAll({ strokeOpacity: 0, width: am5.percent(100), height: am5.percent(100) });

    series.data.setAll(
      data.map((d) => ({
        [dayField]: d[dayField],
        [hourField]: d[hourField],
        [valueField]: d[valueField] ?? 0,
      })),
    );

    series.set("heatRules", [
      { target: series.columns.template, dataField: valueField, min: am5.color(0xeff6ff), max: am5.color(0x3b82f6), key: "fill" },
    ]);
  }, [JSON.stringify(data), dayField, hourField, valueField]);

  return <div ref={ref} style={{ width: "100%", height }} />;
}
