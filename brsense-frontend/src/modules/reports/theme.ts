export const reportBrand = {
  bg: "#0A1226",
  panel: "#111A2E",
  header: "#19243B",
  blue: "#3182CE",
  cyan: "#00ADE0",
  text: "#F5F8FC",
  muted: "#A8BED5",
  line: "#2D3B55",
  green: "#35B98F",
  amber: "#DCAD52",
  purple: "#A197DD",
} as const;

export const darkSeries = [
  "#F5F8FC",
  "#FFD747",
  "#35E69B",
  "#789EFF",
  "#DAA077",
  "#B9CADD",
  "#D993E8",
  "#66D4DD",
];

export const lightSeries = [
  "#1778BD",
  "#B48400",
  "#238E63",
  "#6650B6",
  "#A45C26",
  "#37465B",
  "#9C498D",
  "#168995",
];

export const chartColors = (light: boolean) => ({
  text: light ? "#24384F" : reportBrand.text,
  muted: light ? "#52677D" : reportBrand.muted,
  grid: light ? "#DCE5ED" : reportBrand.line,
  water: light ? reportBrand.blue : "#389AE5",
  et0: light ? "#C87816" : "#F4A64B",
  below: light ? "#FFF3CD" : "#413722",
  target: light ? "#E5F3EA" : "#193C32",
  above: light ? "#E8EFFA" : "#192F49",
  series: light ? lightSeries : darkSeries,
});
