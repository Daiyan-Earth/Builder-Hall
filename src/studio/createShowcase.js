export function createShowcase({
  defaultBlockData, uid
}) {
  const dT = (id, x, y, w, h, text, size, color, extra = {}) => ({ id, type: 'text', x, y, w, h, rot: 0, z: 2, locked: false,
    style: { bg: '', color, borderWidth: 0, opacity: 1, fontFamily: size < 20 ? 'JetBrains Mono' : 'Space Grotesk', fontSize: size, fontWeight: 700, textAlign: 'left', lineHeight: 1.1, padding: 2 }, data: { text }, ...extra });
  const dB = (id, x, y, w, text, bg, color, actions, extra = {}) => ({ id, type: 'pill', x, y, w, h: 52, rot: 0, z: 3, locked: false,
    style: { bg, color, border: '#121212', borderWidth: 1.5, radius: 999, opacity: 1, shadow: true, fontFamily: 'JetBrains Mono', fontSize: 15, fontWeight: 700, textAlign: 'center', padding: 4 }, data: { text }, actions, ...extra });

  function createStarterDeck() {
    return {
      v: 3,
      title: 'Interactive Deck Studio',
      currentSlideId: 's1',
      theme: {
        cream: '#FBF7F0',
        black: '#121212',
        orange: '#FF5500',
        border: '#EAE3D5',
        radius: 12,
        shadow: 4,
        pattern: 'dots'
      },
      slides: [
        {
          id: 's1',
          title: 'Cover — Interactive Builder',
          bg: '',
          script: 'Welcome! Every heading, shape, image, and interactive block on these slides can be dragged, resized, rotated, and customized like Canva—while staying live and interactive when you present.',
          elements: [
            {
              id: uid('el'), type: 'text', x: 64, y: 46, w: 500, h: 34, rot: 0, z: 1, locked: false,
              style: { bg: '', color: '#B84105', border: '', borderWidth: 0, radius: 0, opacity: 1, shadow: false, fontFamily: 'JetBrains Mono', fontSize: 15, fontWeight: 700, italic: false, underline: false, textAlign: 'left', lineHeight: 1.2, padding: 2 },
              data: { text: '01 // UNIVERSAL INTERACTIVE PRESENTATION STUDIO' }
            },
            {
              id: uid('el'), type: 'pill', x: 960, y: 40, w: 256, h: 38, rot: 0, z: 2, locked: false,
              style: { bg: '#121212', color: '#FF5500', border: '#121212', borderWidth: 1.5, radius: 999, opacity: 1, shadow: true, fontFamily: 'JetBrains Mono', fontSize: 14, fontWeight: 700, italic: false, underline: false, textAlign: 'center', lineHeight: 1.2, padding: 6 },
              data: { text: 'FOR ANY TOPIC OR CLASS' }
            },
            {
              id: uid('el'), type: 'divider', x: 64, y: 180, w: 96, h: 16, rot: 0, z: 3, locked: false,
              style: { bg: '#FF5500', color: '#FF5500', border: '', borderWidth: 0, radius: 99, opacity: 1, shadow: false, fontFamily: 'Space Grotesk', fontSize: 14, fontWeight: 700, italic: false, underline: false, textAlign: 'left', lineHeight: 1, padding: 0 },
              data: {}
            },
            {
              id: uid('el'), type: 'text', x: 64, y: 214, w: 980, h: 250, rot: 0, z: 4, locked: false,
              style: { bg: '', color: '#121212', border: '', borderWidth: 0, radius: 0, opacity: 1, shadow: false, fontFamily: 'Space Grotesk', fontSize: 82, fontWeight: 700, italic: false, underline: false, textAlign: 'left', lineHeight: 1.0, padding: 4 },
              data: { text: 'Dynamic Slides.\nBuilt Without Code.' }
            },
            {
              id: uid('el'), type: 'text', x: 64, y: 472, w: 790, h: 108, rot: 0, z: 5, locked: false,
              style: { bg: '', color: '#5A554D', border: '', borderWidth: 0, radius: 0, opacity: 1, shadow: false, fontFamily: 'JetBrains Mono', fontSize: 19, fontWeight: 500, italic: false, underline: false, textAlign: 'left', lineHeight: 1.5, padding: 4 },
              data: { text: 'Build live quizzes, interactive sliders, clickable diagrams, flashcards, drag-and-match games, timelines, and media — then hit Present.' }
            },
            {
              id: uid('el'), type: 'divider', x: 64, y: 612, w: 1152, h: 6, rot: 0, z: 6, locked: false,
              style: { bg: '#121212', color: '#121212', border: '', borderWidth: 0, radius: 2, opacity: 1, shadow: false, fontFamily: 'Space Grotesk', fontSize: 12, fontWeight: 700, italic: false, underline: false, textAlign: 'left', lineHeight: 1, padding: 0 },
              data: {}
            },
            {
              id: uid('el'), type: 'text', x: 64, y: 636, w: 540, h: 42, rot: 0, z: 7, locked: false,
              style: { bg: '', color: '#121212', border: '', borderWidth: 0, radius: 0, opacity: 1, shadow: false, fontFamily: 'JetBrains Mono', fontSize: 14, fontWeight: 700, italic: false, underline: false, textAlign: 'left', lineHeight: 1.4, padding: 2 },
              data: { text: 'TIP: Click any block to move/resize • Paste or drop any image!' }
            },
            {
              id: uid('el'), type: 'text', x: 840, y: 636, w: 376, h: 42, rot: 0, z: 8, locked: false,
              style: { bg: '', color: '#B84105', border: '', borderWidth: 0, radius: 0, opacity: 1, shadow: false, fontFamily: 'JetBrains Mono', fontSize: 14, fontWeight: 700, italic: false, underline: false, textAlign: 'right', lineHeight: 1.4, padding: 2 },
              data: { text: 'PRESS [F] TO PRESENT • [E] TO PREVIEW' }
            }
          ]
        },
        {
          id: 's2',
          title: 'Deck Roadmap & Index',
          bg: '',
          script: 'This Interactive Index block automatically stays synced with every slide in your deck.',
          elements: [
            dT(uid('el'), 64, 40, 400, 28, '02 // LIVE DECK MAP', 14, '#B84105'),
            dT(uid('el'), 64, 68, 620, 56, 'Interactive Roadmap', 42, '#121212'),
            {
              id: uid('el'), type: 'index-grid', x: 64, y: 152, w: 1152, h: 500, rot: 0, z: 3, locked: false,
              style: { bg: '', color: '#121212', border: '', borderWidth: 0, radius: 12, opacity: 1, shadow: false, fontFamily: 'Space Grotesk', fontSize: 16, fontWeight: 700, italic: false, underline: false, textAlign: 'left', lineHeight: 1.3, padding: 4 },
              data: defaultBlockData('index-grid')
            }
          ]
        },
        {
          id: 's3',
          title: 'Quiz / Poll & Live Slider',
          bg: '',
          script: 'On the left is a Quiz & Poll block bound to {{score}}. On the right is a Slider Calculator bound to {{minutes}} — move the slider in Preview/Present mode and watch the live text below react immediately!',
          elements: [
            dT(uid('el'), 56, 34, 520, 26, '03 // LIVE AUDIENCE QUIZ + VARIABLE SLIDER', 14, '#B84105'),
            dT(uid('el'), 56, 60, 820, 50, 'Quizzes, Polls & What-If Sliders', 38, '#121212'),
            {
              id: uid('el'), type: 'quiz-poll', x: 56, y: 134, w: 580, h: 460, rot: 0, z: 3, locked: false,
              style: { bg: '#FBF7F0', color: '#121212', border: '#121212', borderWidth: 1.5, radius: 12, opacity: 1, shadow: true, fontFamily: 'Space Grotesk', fontSize: 14, fontWeight: 600, padding: 16 },
              data: defaultBlockData('quiz-poll')
            },
            {
              id: uid('el'), type: 'slider-calc', x: 660, y: 134, w: 564, h: 350, rot: 0, z: 4, locked: false,
              style: { bg: '#FBF7F0', color: '#121212', border: '#121212', borderWidth: 1.5, radius: 12, opacity: 1, shadow: true, fontFamily: 'Space Grotesk', fontSize: 14, fontWeight: 600, padding: 16 },
              data: defaultBlockData('slider-calc')
            },
            {
              id: uid('el'), type: 'rect', x: 660, y: 504, w: 564, h: 90, rot: 0, z: 5, locked: false,
              style: { bg: '#121212', color: '#FBF7F0', border: '#121212', borderWidth: 1.5, radius: 12, opacity: 1, shadow: true, fontFamily: 'JetBrains Mono', fontSize: 16, fontWeight: 700, textAlign: 'center', padding: 14 },
              data: { text: 'Live Sync -> Score: {{score}} pts  |  Study: {{minutes}} min/day' }
            },
            dT(uid('el'), 56, 616, 1168, 36, 'Bonus: Great commitment! Over 60 min/day unlocks rapid mastery.', 18, '#B84105', { showIf: { name: 'minutes', op: '>=', value: '60' } })
          ]
        },
        {
          id: 's4',
          title: 'Hotspot Diagram & Flashcard',
          bg: '',
          script: 'Click the numbered pins on the diagram to inspect each component, and click the 3D Flashcard on the right to flip between prompt and explanation.',
          elements: [
            dT(uid('el'), 56, 34, 520, 26, '04 // VISUAL EXPLORATION & ACTIVE RECALL', 14, '#B84105'),
            dT(uid('el'), 56, 60, 820, 50, 'Clickable Hotspots & 3D Flashcards', 38, '#121212'),
            {
              id: uid('el'), type: 'hotspot-reveal', x: 56, y: 134, w: 670, h: 520, rot: 0, z: 3, locked: false,
              style: { bg: '#FBF7F0', color: '#121212', border: '#121212', borderWidth: 1.5, radius: 12, opacity: 1, shadow: true, fontFamily: 'Space Grotesk', fontSize: 14, fontWeight: 600, padding: 14 },
              data: defaultBlockData('hotspot-reveal')
            },
            {
              id: uid('el'), type: 'flip-card', x: 748, y: 134, w: 476, h: 520, rot: 0, z: 4, locked: false,
              style: { bg: '', color: '#121212', border: '', borderWidth: 0, radius: 12, opacity: 1, shadow: false, fontFamily: 'Space Grotesk', fontSize: 15, fontWeight: 600, padding: 0 },
              data: defaultBlockData('flip-card')
            }
          ]
        },
        {
          id: 's5',
          title: 'Drag & Match + Timeline Stepper',
          bg: '',
          script: 'On top, drag concepts onto their matching cards (or tap left then right). Below, click steps or Auto-Play the Timeline Stepper.',
          elements: [
            dT(uid('el'), 56, 28, 520, 26, '05 // HANDS-ON ACTIVITIES & SEQUENCES', 14, '#B84105'),
            dT(uid('el'), 56, 54, 820, 44, 'Drag & Match + Timeline Stepper', 34, '#121212'),
            {
              id: uid('el'), type: 'drag-match', x: 56, y: 112, w: 1168, h: 288, rot: 0, z: 3, locked: false,
              style: { bg: '#FBF7F0', color: '#121212', border: '#121212', borderWidth: 1.5, radius: 12, opacity: 1, shadow: true, fontFamily: 'Space Grotesk', fontSize: 14, fontWeight: 600, padding: 12 },
              data: defaultBlockData('drag-match')
            },
            {
              id: uid('el'), type: 'timeline-stepper', x: 56, y: 416, w: 1168, h: 260, rot: 0, z: 4, locked: false,
              style: { bg: '#FBF7F0', color: '#121212', border: '#121212', borderWidth: 1.5, radius: 12, opacity: 1, shadow: true, fontFamily: 'Space Grotesk', fontSize: 14, fontWeight: 600, padding: 12 },
              data: defaultBlockData('timeline-stepper')
            }
          ]
        },
        {
          id: 's6',
          title: 'Before/After, Tabs & Media',
          bg: '',
          script: 'Compare static vs. interactive slides with the drag curtain, switch views with Tabs, or drop in your own images and YouTube videos with the Media block.',
          elements: [
            dT(uid('el'), 56, 28, 520, 26, '06 // COMPARE, TABS & MEDIA EMBEDS', 14, '#B84105'),
            dT(uid('el'), 56, 54, 820, 44, 'Before / After, Tabs & Visual Media', 34, '#121212'),
            {
              id: uid('el'), type: 'diff-slider', x: 56, y: 116, w: 620, h: 544, rot: 0, z: 3, locked: false,
              style: { bg: '#FBF7F0', color: '#121212', border: '#121212', borderWidth: 1.5, radius: 12, opacity: 1, shadow: true, fontFamily: 'Space Grotesk', fontSize: 14, fontWeight: 600, padding: 14 },
              data: defaultBlockData('diff-slider')
            },
            {
              id: uid('el'), type: 'tabbed-view', x: 696, y: 116, w: 528, h: 274, rot: 0, z: 4, locked: false,
              style: { bg: '#FBF7F0', color: '#121212', border: '#121212', borderWidth: 1.5, radius: 12, opacity: 1, shadow: true, fontFamily: 'Space Grotesk', fontSize: 14, fontWeight: 600, padding: 12 },
              data: defaultBlockData('tabbed-view')
            },
            {
              id: uid('el'), type: 'media-block', x: 696, y: 406, w: 528, h: 254, rot: 0, z: 5, locked: false,
              style: { bg: '#FBF7F0', color: '#121212', border: '#121212', borderWidth: 1.5, radius: 12, opacity: 1, shadow: true, fontFamily: 'Space Grotesk', fontSize: 13, fontWeight: 600, padding: 10 },
              data: defaultBlockData('media-block')
            }
          ]
        },
        {
          id: 's7', title: 'Custom Actions & Variables', bg: '',
          script: 'Click +1 POINT three times to unlock the message. Hover the dark card to reveal its tooltip (and move out to hide it), and watch the bottom line appear automatically after 1 second.',
          elements: [
            dT('d-tag', 56, 34, 480, 26, '07 // CLICK ACTIONS, HOVER, CONDITIONS', 14, '#B84105'),
            dT('d-head', 56, 62, 900, 52, 'Build Custom Rules on Any Element', 38, '#121212'),
            dT('d-score', 56, 150, 520, 80, 'Score: {{score}}', 64, '#121212'),
            dB('d-add', 56, 260, 220, '+1 POINT', '#B84105', '#FBF7F0', [{ on: 'click', type: 'addvar', name: 'score', value: '1' }, { on: 'click', type: 'anim', target: 'd-score', anim: 'pulse' }]),
            dB('d-reset', 296, 260, 160, 'RESET', '#FBF7F0', '#121212', [{ on: 'click', type: 'setvar', name: 'score', value: '0' }]),
            dT('d-win', 56, 340, 640, 40, 'UNLOCKED: you reached 3 points!', 24, '#B84105', { showIf: { name: 'score', op: '>=', value: '3' } }),
            { id: 'd-hover', type: 'rect', x: 720, y: 150, w: 440, h: 130, rot: 0, z: 2, locked: false, style: { bg: '#121212', color: '#FBF7F0', border: '#121212', borderWidth: 1.5, radius: 12, opacity: 1, shadow: true, fontFamily: 'JetBrains Mono', fontSize: 20, fontWeight: 700, textAlign: 'center', padding: 8 }, data: { text: 'HOVER ME' }, actions: [{ on: 'hover', type: 'show', target: 'd-tip' }, { on: 'leave', type: 'hide', target: 'd-tip' }] },
            dT('d-tip', 720, 296, 440, 60, 'Shows while hovering and hides when you leave!', 16, '#5A554D', { startHidden: true }),
            dT('d-auto', 56, 460, 640, 40, 'Appeared by itself, 1 second after the slide opened.', 18, '#121212', { startHidden: true, actions: [{ on: 'enter', delay: 1, type: 'show', target: 'self' }, { on: 'enter', delay: 1, type: 'anim', target: 'self', anim: 'bounce' }] }),
            dB('d-next', 56, 560, 520, 'REVEAL A SECRET ON SLIDE 9', '#121212', '#FF5500', [{ on: 'click', type: 'show', target: 'd-secret' }, { on: 'click', type: 'goto', target: 's9' }])
          ]
        },
        {
          id: 's8', title: 'Clicker Steps & Block Triggers', bg: '',
          script: 'Press Space or Right Arrow to reveal Step 1, Step 2, and Step 3 one click at a time! Also click Flip Card on the left — its When Card Flips trigger unlocks the bonus callout below it.',
          elements: [
            dT('d8-tag', 56, 34, 560, 26, '08 // CLICKER BUILDS + BLOCK EVENTS', 14, '#B84105'),
            dT('d8-head', 56, 60, 920, 48, 'Step-by-Step Reveals & Smart Triggers', 36, '#121212'),
            {
              id: 'd8-flip', type: 'flip-card', x: 56, y: 130, w: 500, h: 390, rot: 0, z: 3, locked: false,
              style: { bg: '', color: '#121212', border: '', borderWidth: 0, radius: 12, opacity: 1, shadow: false, fontFamily: 'Space Grotesk', fontSize: 15, fontWeight: 600, padding: 0 },
              data: {
                frontTag: 'BLOCK TRIGGER DEMO',
                frontTitle: 'Flip Me!',
                frontPrompt: 'Flipping this card automatically triggers an action on this slide.',
                frontHint: 'Click to flip & unlock the secret badge below',
                backTag: 'TRIGGER FIRED!',
                backAnswer: 'Blocks can now show/hide elements, update {{vars}}, or jump slides.',
                points: [{ title: 'Event: When card flips', desc: 'Reveals the orange bonus card below automatically.' }]
              },
              actions: [{ on: 'card-flip', type: 'show', target: 'd8-bonus' }, { on: 'card-flip', type: 'anim', target: 'd8-bonus', anim: 'pulse' }]
            },
            {
              id: 'd8-bonus', type: 'rect', x: 56, y: 540, w: 500, h: 110, rot: 0, z: 4, locked: false, startHidden: true,
              style: { bg: '#B84105', color: '#FBF7F0', border: '#121212', borderWidth: 1.5, radius: 12, opacity: 1, shadow: true, fontFamily: 'Space Grotesk', fontSize: 18, fontWeight: 700, textAlign: 'center', padding: 14 },
              data: { text: 'UNLOCKED BY FLASHCARD FLIP!\nEvery interactive block can now drive actions.' }
            },
            dT('d8-hint', 590, 130, 620, 36, 'PRESS [SPACE] OR [->] TO REVEAL STEPS:', 14, '#5A554D'),
            {
              id: 'd8-s1', type: 'rect', x: 590, y: 180, w: 620, h: 126, rot: 0, z: 5, locked: false, step: 1, stepAnim: 'fade-up',
              style: { bg: '#FBF7F0', color: '#121212', border: '#121212', borderWidth: 1.5, radius: 12, opacity: 1, shadow: true, fontFamily: 'Space Grotesk', fontSize: 20, fontWeight: 700, textAlign: 'left', padding: 18 },
              data: { text: 'STEP 01 // Hook Your Audience\nReveal points one click at a time with your clicker or Spacebar.' }
            },
            {
              id: 'd8-s2', type: 'rect', x: 590, y: 330, w: 620, h: 126, rot: 0, z: 6, locked: false, step: 2, stepAnim: 'fade-up',
              style: { bg: '#FBF7F0', color: '#121212', border: '#121212', borderWidth: 1.5, radius: 12, opacity: 1, shadow: true, fontFamily: 'Space Grotesk', fontSize: 20, fontWeight: 700, textAlign: 'left', padding: 18 },
              data: { text: 'STEP 02 // Pace Complex Ideas\nKeep slides uncluttered until you are ready to discuss each piece.' }
            },
            {
              id: 'd8-s3', type: 'rect', x: 590, y: 480, w: 620, h: 126, rot: 0, z: 7, locked: false, step: 3, stepAnim: 'pop',
              style: { bg: '#121212', color: '#FBF7F0', border: '#FF5500', borderWidth: 2, radius: 12, opacity: 1, shadow: true, fontFamily: 'Space Grotesk', fontSize: 20, fontWeight: 700, textAlign: 'left', padding: 18 },
              data: { text: 'STEP 03 // Next Click Advances Slide\nOnce all steps appear, ArrowRight / Space moves to the next slide.' }
            }
          ]
        },
        {
          id: 's9', title: 'Cross-Slide Target', bg: '',
          script: 'This text lives on this slide, but a button on slide 7 made it visible.',
          elements: [
            dT('d-h8', 56, 60, 900, 52, 'Actions Can Reach Other Slides', 38, '#121212'),
            dT('d-secret', 56, 200, 900, 90, 'You unlocked this from slide 7.', 44, '#B84105', { startHidden: true }),
            dB('d-back', 56, 360, 260, '<- BACK TO SLIDE 7', '#FBF7F0', '#121212', [{ on: 'click', type: 'goto', target: 's7' }])
          ]
        },
        {
          id: 's10', title: 'Graph Systems', bg: '',
          script: 'Left: drag the a and b sliders to reshape the curves, hover to trace, click to pin a point, toggle TANGENT, scroll to zoom and drag to pan. Right: click a node to see its connections, or switch to PATH mode and pick two nodes to find the cheapest route.',
          elements: [
            dT('d10-tag', 40, 30, 600, 26, '10 // GRAPH SYSTEMS', 14, '#B84105'),
            dT('d10-head', 40, 54, 1100, 52, 'Plot It. Link It. Explore It.', 38, '#121212'),
            {
              id: 'd10-plot', type: 'graph-plot', x: 40, y: 124, w: 610, h: 440, rot: 0, z: 3, locked: false,
              style: { bg: '#FBF7F0', color: '#121212', border: '#121212', borderWidth: 1.5, radius: 12, opacity: 1, shadow: true, fontFamily: 'Space Grotesk', fontSize: 14, fontWeight: 600, padding: 12 },
              data: Object.assign(defaultBlockData('graph-plot'), { traceVar: 'tx', traceYVar: 'ty' })
            },
            dT('d10-read', 40, 580, 610, 30, 'Pinned trace:  x = {{tx}}   f1(x) = {{ty}}', 16, '#121212'),
            {
              id: 'd10-net', type: 'network-graph', x: 670, y: 124, w: 570, h: 440, rot: 0, z: 3, locked: false,
              style: { bg: '#FBF7F0', color: '#121212', border: '#121212', borderWidth: 1.5, radius: 12, opacity: 1, shadow: true, fontFamily: 'Space Grotesk', fontSize: 14, fontWeight: 600, padding: 12 },
              data: Object.assign(defaultBlockData('network-graph'), { selectedVar: 'node', costVar: 'cost' })
            },
            dT('d10-read2', 670, 580, 570, 30, 'Selected node: {{node}}   Last path cost: {{cost}}', 16, '#121212'),
            dT('d10-hint', 40, 640, 1200, 30, 'Both blocks write to deck variables, so any text, slider or action elsewhere in the deck can react to them.', 14, '#5A554D')
          ]
        }
      ]
    };
  }
  return { createStarterDeck };
}
