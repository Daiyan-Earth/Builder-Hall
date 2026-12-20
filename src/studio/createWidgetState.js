export function createWidgetState({
  shuffleIndices, state
}) {
  function createQuizPollRuntime(el, context = {}) {
    const d = el.data || {};
    {
        return {
          picked: null,
          scored: false,
          votes: (d.options || []).map(o => Number(o.votes) || 0)
        };
      }
  }

  function createSliderCalcRuntime(el, context = {}) {
    const d = el.data || {};
    {
        const initVal = (d.varName && state.iRuntime.vars[d.varName] !== undefined)
          ? Number(state.iRuntime.vars[d.varName])
          : Number(d.defaultValue ?? d.min ?? 0);
        if (d.varName && state.iRuntime.vars[d.varName] === undefined) state.iRuntime.vars[d.varName] = initVal;
        return { val: initVal };
      }
  }

  function createHotspotRevealRuntime(el, context = {}) {
    const d = el.data || {};
    {
        return { activePin: (d.pins && d.pins.length) ? 0 : -1, visited: (d.pins && d.pins.length) ? [0] : [] };
      }
  }

  function createFlipCardRuntime(el, context = {}) {
    const d = el.data || {};
    {
        return { flipped: false };
      }
  }

  function createDragMatchRuntime(el, context = {}) {
    const d = el.data || {};
    {
        const n = (d.pairs || []).length;
        return {
          order: shuffleIndices(n),
          matches: {},
          pickedLeft: null,
          checked: false,
          scored: false
        };
      }
  }

  function createTimelineStepperRuntime(el, context = {}) {
    const d = el.data || {};
    {
        return { activeIdx: 0 };
      }
  }

  function createMediaBlockRuntime(el, context = {}) {
    const d = el.data || {};
    {
        return {};
      }
  }

  function createDiffSliderRuntime(el, context = {}) {
    const d = el.data || {};
    {
        return { split: Number(d.split ?? 50) };
      }
  }

  function createTabbedViewRuntime(el, context = {}) {
    const d = el.data || {};
    {
        return { tabIdx: 0 };
      }
  }

  function createIndexGridRuntime(el, context = {}) { return {}; }

  function createChartBlockRuntime(el, context = {}) {
    const d = el.data || {};
    {
        return { activeIdx: 0, chartType: d.chartType || 'bar' };
      }
  }

  function createGraphPlotRuntime(el, context = {}) {
    const d = el.data || {};
    {
        return { view: null, traceX: null, pinned: false, tangent: !!d.showTangent, params: {} };
      }
  }

  function createDataGraphRuntime(el, context = {}) { return {}; }

  function createNetworkGraphRuntime(el, context = {}) {
    const d = el.data || {};
    {
        return { mode: d.mode === 'path' ? 'path' : 'explore', sel: null, pathA: null, pathB: null, path: null, pos: null };
      }
  }

  function createTableBlockRuntime(el, context = {}) {
    const d = el.data || {};
    {
        return { query: '', sortCol: -1, sortDir: 1, selectedRow: -1 };
      }
  }

  function createCodeWalkRuntime(el, context = {}) { return {}; }

  const BUILTIN_COMPONENT_RUNTIMES = Object.freeze({
    'quiz-poll': createQuizPollRuntime,
    'slider-calc': createSliderCalcRuntime,
    'hotspot-reveal': createHotspotRevealRuntime,
    'flip-card': createFlipCardRuntime,
    'drag-match': createDragMatchRuntime,
    'timeline-stepper': createTimelineStepperRuntime,
    'media-block': createMediaBlockRuntime,
    'diff-slider': createDiffSliderRuntime,
    'tabbed-view': createTabbedViewRuntime,
    'index-grid': createIndexGridRuntime,
    'chart-block': createChartBlockRuntime,
    'graph-plot': createGraphPlotRuntime,
    'data-graph': createDataGraphRuntime,
    'network-graph': createNetworkGraphRuntime,
    'table-block': createTableBlockRuntime,
    'code-walk': createCodeWalkRuntime
  });
  return { BUILTIN_COMPONENT_RUNTIMES };
}
