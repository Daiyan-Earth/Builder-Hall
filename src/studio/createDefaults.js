export function createDefaults({ STARTER_DIAGRAM_SVG, STARTER_MEDIA_SVG }) {
  function createQuizPollDefaults() { return {
          mode: 'quiz',
          question: 'Which strategy makes a presentation most memorable to an audience?',
          options: [
            { label: 'Walls of tiny bullet-point text', votes: 1, correct: false },
            { label: 'Interactive visuals & live audience checks', votes: 8, correct: true },
            { label: 'Reading directly off every slide', votes: 0, correct: false },
            { label: 'Zero structure or pacing', votes: 0, correct: false }
          ],
          explanation: 'Active participation boosts retention far more than passive reading.',
          scoreVar: 'score',
          points: 1,
          allowReset: true
        }; }

  function createSliderCalcDefaults() { return {
          title: 'Live Impact Estimator',
          label: 'Daily Study Minutes',
          varName: 'minutes',
          min: 5,
          max: 120,
          step: 5,
          defaultValue: 30,
          prefix: '',
          unit: ' min/day',
          formulaEnabled: true,
          resultLabel: 'Monthly Focus Time',
          formula: 'round(val * 30 / 60)',
          resultPrefix: '',
          resultUnit: ' hrs/mo',
          presets: [
            { label: 'Light', value: 15 },
            { label: 'Steady', value: 45 },
            { label: 'Deep', value: 90 }
          ]
        }; }

  function createHotspotRevealDefaults() { return {
          title: 'Interactive Diagram — Click Any Pin',
          imageUrl: STARTER_DIAGRAM_SVG,
          hint: 'Click numbered pins to inspect each stage.',
          pins: [
            { x: 25, y: 56, title: '01 // Solar Array', body: 'Photovoltaic cells capture sunlight and generate direct current (DC) power.' },
            { x: 54, y: 56, title: '02 // Battery Bank', body: 'Stores surplus daytime energy so power stays steady overnight.' },
            { x: 81, y: 56, title: '03 // Home Grid', body: 'Inverter converts stored energy into AC power for everyday appliances.' }
          ]
        }; }

  function createFlipCardDefaults() { return {
          frontTag: 'CONCEPT FLASHCARD',
          frontTitle: 'Active Recall',
          frontPrompt: 'Why does testing yourself beat re-reading notes twice?',
          frontHint: 'Click anywhere on the card to reveal the answer',
          backTag: 'ANSWER & TAKEAWAYS',
          backAnswer: 'Retrieving an answer from memory strengthens neural pathways far more than passive review.',
          points: [
            { title: '01 // Effortful Retrieval', desc: 'Struggling slightly to recall locks in long-term memory.' },
            { title: '02 // Instant Gap Check', desc: 'Immediately reveals what you actually know vs. recognize.' }
          ]
        }; }

  function createDragMatchDefaults() { return {
          title: 'Match Each Concept to Its Best Use Case',
          leftHeader: 'CONCEPT',
          rightHeader: 'BEST USE CASE',
          pairs: [
            { prompt: 'Quiz / Poll', match: 'Check class understanding live' },
            { prompt: 'Slider', match: 'Explore "what-if" numbers' },
            { prompt: 'Hotspot Map', match: 'Explain parts of an image' },
            { prompt: '3D Flashcard', match: 'Reveal answers on click' }
          ],
          scoreVar: '',
          pointsPerMatch: 1
        }; }

  function createTimelineStepperDefaults() { return {
          layout: 'flow',
          title: 'Project Launch Sequence',
          playLabel: 'AUTO-PLAY',
          banner: 'TIP: Click any step or press Auto-Play to walk through live.',
          steps: [
            { badge: 'STEP 01', title: 'Hook', sub: '0:00 – 0:30', detail: 'Open with a surprising question or live audience poll.' },
            { badge: 'STEP 02', title: 'Explore', sub: '0:30 – 2:00', detail: 'Let viewers test a slider or click diagram hotspots.' },
            { badge: 'STEP 03', title: 'Compare', sub: '2:00 – 3:30', detail: 'Use a Before/After visual to make the contrast obvious.' },
            { badge: 'STEP 04', title: 'Check', sub: '3:30 – 5:00', detail: 'Finish with a quick Drag & Match or Quiz recap.' }
          ]
        }; }

  function createMediaBlockDefaults() { return {
          mediaType: 'image',
          src: STARTER_MEDIA_SVG,
          embedUrl: '',
          fit: 'contain',
          caption: 'Click "CONTENT" or drag an image onto the canvas to replace.',
          alt: 'Presentation media visual'
        }; }

  function createDiffSliderDefaults() { return {
          mode: 'text',
          leftBadge: 'BEFORE // STATIC SLIDE',
          leftSub: 'Passive Bullet Points',
          leftBody: '• Lots of dense text to read\n• Fixed numbers nobody can test\n• Audience zones out after 60 seconds\n• Hard to show cause & effect',
          leftImage: '',
          leftNote: 'Static slides talk AT your audience',
          rightBadge: 'AFTER // INTERACTIVE',
          rightSub: 'Live & Hands-On',
          rightBody: '✓ Live polls & instant class feedback\n✓ Sliders that recalculate numbers live\n✓ Clickable hotspots & reveal cards\n✓ Memorable hands-on storytelling',
          rightImage: '',
          rightNote: 'Interactive slides engage WITH your audience',
          split: 50
        }; }

  function createTabbedViewDefaults() { return {
          tabs: [
            { label: 'OVERVIEW', title: 'Core Idea', body: 'Press V or click tabs to switch perspectives without leaving the slide.\n\nGreat for keeping slides clean while packing deeper context.' },
            { label: 'EVIDENCE', title: 'Key Data & Examples', body: '• 2x higher audience recall with interactive visuals\n• Cuts slide clutter by grouping related sub-topics\n• Works smoothly during live Q&A' },
            { label: 'TAKEAWAY', title: 'Action Step', body: '1. Keep each slide focused on one question.\n2. Put supporting details inside extra tabs.\n3. Let your audience explore at your pace.' }
          ]
        }; }

  function createIndexGridDefaults() { return {
          buttonLabel: 'GO ->'
        }; }

  function createChartBlockDefaults() { return {
          title: 'Engagement Breakdown',
          chartType: 'bar',
          unit: '%',
          showValues: true,
          allowSwitch: true,
          selectedVar: '',
          items: [
            { label: 'Passive', value: '28', note: 'Students simply listening to static slides.' },
            { label: 'Poll Q&A', value: '64', note: 'Audience answers live multiple-choice checks.' },
            { label: 'Hotspots', value: '82', note: 'Learners inspect clickable diagrams themselves.' },
            { label: 'Lab Sim', value: '94', note: 'Interactive sliders & charts drive curiosity.' }
          ]
        }; }

  function createDataGraphDefaults() { return {
          title: 'My Data Graph', xLabel: 'x', yLabel: 'y', plot: 'both',
          series: [{ name: 'Series 1', color: '', colorMode: 'auto', points: [{ x: '', y: '' }] }]
        }; }

  function createGraphPlotDefaults() { return {
          title: 'Function Explorer',
          curves: [
            { expr: 'a*sin(b*x)', color: '', colorMode: 'auto' },
            { expr: 'x/3', color: '', colorMode: 'auto' }
          ],
          params: [
            { name: 'a', value: 2, min: -5, max: 5, step: 0.1, bind: '' },
            { name: 'b', value: 1, min: 0.2, max: 4, step: 0.1, bind: '' }
          ],
          xMin: -10, xMax: 10, yMin: -6, yMax: 6,
          showGrid: true, showKeyPoints: true, allowPanZoom: true, showTangent: false,
          traceVar: '', traceYVar: ''
        }; }

  function createNetworkGraphDefaults() { return {
          title: 'System Map',
          mode: 'explore',
          layout: 'force',
          seed: 1,
          allowDrag: true,
          allowModeSwitch: true,
          showWeights: true,
          selectedVar: '',
          costVar: '',
          nodes: [
            { label: 'Browser', note: 'Sends every request.' },
            { label: 'CDN', note: 'Serves cached static files.' },
            { label: 'Gateway', note: 'Routes and authenticates traffic.' },
            { label: 'Auth', note: 'Checks who the user is.' },
            { label: 'Orders', note: 'Creates and tracks purchases.' },
            { label: 'Payments', note: 'Charges the card.' },
            { label: 'Database', note: 'Stores everything durable.' }
          ],
          edges: [
            { a: 'Browser', b: 'CDN', dir: true, w: 1 },
            { a: 'Browser', b: 'Gateway', dir: true, w: 2 },
            { a: 'Gateway', b: 'Auth', dir: true, w: 1 },
            { a: 'Gateway', b: 'Orders', dir: true, w: 2 },
            { a: 'Orders', b: 'Payments', dir: true, w: 3 },
            { a: 'Orders', b: 'Database', dir: true, w: 4 },
            { a: 'Auth', b: 'Database', dir: true, w: 2 },
            { a: 'Payments', b: 'Database', dir: true, w: 1 }
          ]
        }; }

  function createCodeWalkDefaults() { return {
          title: 'VehicleHierarchy.java',
          fontSize: 18,
          code: 'class Vehicle {\n    int speed = 0;\n    void stop() { speed = 0; }\n    void move() { System.out.println("Moving"); }\n}\nclass ElectricCar extends Vehicle {\n    int batteryKwh = 82;\n    @Override void move() { System.out.println("Silent Glide"); }\n}\nclass Drone extends Vehicle {\n    @Override void move() { System.out.println("Rotor Lift"); }\n}',
          steps: '1-5: Parent Base | Vehicle superclass holds shared speed state and stop() implementation.\n6-9: ElectricCar | ElectricCar inherits speed and stop(), then overrides move().\n10-12: Drone Child | Drone reuses the parent class with its own move().'
        }; }

  function createTableBlockDefaults() { return {
          title: 'Format Comparison Matrix',
          searchable: true,
          sortable: true,
          columns: ['Format', 'Recall Rate', 'Prep Time', 'Best Use'],
          rows: [
            ['Static Deck', '38%', '10 min', 'Announcements'],
            ['Live Quiz', '79%', '12 min', 'Concept checks'],
            ['Hotspot Map', '86%', '15 min', 'Diagrams & hardware'],
            ['Chart + Table', '91%', '14 min', 'Data storytelling']
          ]
        }; }

  const BUILTIN_COMPONENT_DEFAULTS = Object.freeze({
    'quiz-poll': createQuizPollDefaults,
    'slider-calc': createSliderCalcDefaults,
    'hotspot-reveal': createHotspotRevealDefaults,
    'flip-card': createFlipCardDefaults,
    'drag-match': createDragMatchDefaults,
    'timeline-stepper': createTimelineStepperDefaults,
    'media-block': createMediaBlockDefaults,
    'diff-slider': createDiffSliderDefaults,
    'tabbed-view': createTabbedViewDefaults,
    'index-grid': createIndexGridDefaults,
    'chart-block': createChartBlockDefaults,
    'graph-plot': createGraphPlotDefaults,
    'data-graph': createDataGraphDefaults,
    'network-graph': createNetworkGraphDefaults,
    'table-block': createTableBlockDefaults,
    'code-walk': createCodeWalkDefaults
  });
  return BUILTIN_COMPONENT_DEFAULTS;
}
