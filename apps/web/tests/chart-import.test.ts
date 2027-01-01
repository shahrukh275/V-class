// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { parseChart } from '../src/chart-import';

const chart = (kind: string, series: string) => `<?xml version="1.0"?>
<c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
  <c:chart>
    <c:title><c:tx><c:rich><a:p><a:r><a:t>বিক্রি · Sales</a:t></a:r></a:p></c:rich></c:tx></c:title>
    <c:plotArea><c:${kind}>${series}</c:${kind}></c:plotArea>
  </c:chart>
</c:chartSpace>`;

const oneSeries = `
  <c:ser>
    <c:tx><c:strRef><c:strCache><c:pt idx="0"><c:v>জানু</c:v></c:pt></c:strCache></c:strRef></c:tx>
    <c:cat><c:strRef><c:strCache>
      <c:pt idx="0"><c:v>১ম</c:v></c:pt><c:pt idx="1"><c:v>২য়</c:v></c:pt><c:pt idx="2"><c:v>৩য়</c:v></c:pt>
    </c:strCache></c:strRef></c:cat>
    <c:val><c:numRef><c:numCache>
      <c:pt idx="0"><c:v>10</c:v></c:pt><c:pt idx="1"><c:v>25</c:v></c:pt><c:pt idx="2"><c:v>15</c:v></c:pt>
    </c:numCache></c:numRef></c:val>
  </c:ser>`;

describe('a PowerPoint chart keeps its numbers', () => {
  it('reads a bar chart, its categories and its values', () => {
    const parsed = parseChart(chart('barChart', oneSeries));
    expect(parsed?.kind).toBe('bar');
    expect(parsed?.title).toBe('বিক্রি · Sales');
    expect(parsed?.categories).toEqual(['১ম', '২য়', '৩য়']);
    expect(parsed?.series[0].values).toEqual([10, 25, 15]);
  });

  it('knows a line chart and a pie chart', () => {
    expect(parseChart(chart('lineChart', oneSeries))?.kind).toBe('line');
    expect(parseChart(chart('pieChart', oneSeries))?.kind).toBe('pie');
  });

  it('reads several series', () => {
    const two = oneSeries + oneSeries.replace('জানু', 'ফেব্রু');
    const parsed = parseChart(chart('barChart', two));
    expect(parsed?.series).toHaveLength(2);
    expect(parsed?.series[1].name).toBe('ফেব্রু');
  });

  it('refuses a chart with no cached numbers instead of drawing an empty box', () => {
    expect(parseChart(chart('barChart', '<c:ser><c:tx><c:strRef><c:strCache><c:pt idx="0"><c:v>x</c:v></c:pt></c:strCache></c:strRef></c:tx></c:ser>'))).toBeNull();
    expect(parseChart('<not-a-chart/>')).toBeNull();
  });
});
