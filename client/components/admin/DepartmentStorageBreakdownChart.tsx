import React from "react";
import * as am5 from "@amcharts/amcharts5";
import * as am5percent from "@amcharts/amcharts5/percent";
import am5themes_Animated from "@amcharts/amcharts5/themes/Animated";

export function DepartmentStorageBreakdownChart({
  data,
  height = 320,
  total,
}: {
  data: { department_name: string; total_storage: number }[];
  height?: number | string;
  total?: number;
}) {
  const ref = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (!ref.current) return;
    const root = am5.Root.new(ref.current);
    root.setThemes([am5themes_Animated.new(root)]);

    const chart = root.container.children.push(
      am5percent.PieChart.new(root, {
        layout: root.verticalLayout,
        innerRadius: am5.percent(40),
      }),
    );

    const series = chart.series.push(
      am5percent.PieSeries.new(root, {
        name: "Storage",
        categoryField: "category",
        valueField: "value",
      }),
    );

    const items = (Array.isArray(data) ? data : [])
      .filter((d) => (d?.total_storage ?? 0) > 0)
      .slice(0, 10)
      .map((d) => ({ category: d.department_name, value: Number(d.total_storage) || 0 }));

    if (items.length === 0) {
      root.dispose();
      return;
    }

    series.data.setAll(items);

    const legend = chart.children.push(
      am5.Legend.new(root, {
        centerX: am5.p50,
        x: am5.p50,
        marginTop: 12,
      }),
    );
    legend.data.setAll(series.dataItems);

    if (typeof total === "number" && total > 0) {
      series.children.push(
        am5.Label.new(root, {
          text: `${Math.round((items.reduce((a, b) => a + b.value, 0) / total) * 100)}% used`,
          fontSize: 14,
          centerX: am5.p50,
          centerY: am5.p50,
          populateText: true,
        }),
      );
    }

    return () => root.dispose();
  }, [JSON.stringify(data), total]);

  return <div ref={ref} style={{ width: "100%", height }} />;
}
