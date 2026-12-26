// Keep the source byte-identical across preview generations. The editor CSP
// pins this script at build time. The random channel ID travels separately.
export const previewProbe = `(() => {
  const nonce = document.currentScript.dataset.channel;
  if (window.parent === window || !nonce) return;
  document.documentElement.setAttribute('data-kds-fill', '1');
  let failed = false;
  window.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !e.repeat && !e.isComposing && !e.defaultPrevented)
      window.parent.postMessage({type:'kds-preview-escape', nonce}, '*');
  });
  window.addEventListener('error', () => { failed = true; });
  window.addEventListener('message', e => {
    if (e.source !== window.parent) return;
    const d = e.data;
    if (!d || typeof d !== 'object' || Array.isArray(d) || Object.keys(d).length !== 2 ||
        d.type !== 'kds-layout-req' || d.nonce !== nonce) return;
    const frame = document.getElementById('kds-component-frame');
    const node = frame?.querySelector(':scope > .el-node[data-mounted]');
    const content = node?.querySelector('.el-content');
    if (failed || !content || !node.offsetWidth || !node.offsetHeight ||
        !frame.clientWidth || !frame.clientHeight) return;
    const type = node.dataset.elType;
    if (['text','pill'].includes(type) && !content.innerText.trim()) return;
    if (type === 'image' && !content.querySelector('img')) return;
    if (Array.from(content.querySelectorAll('img')).some(img => !img.complete || !img.naturalWidth)) return;
    const rect = frame.getBoundingClientRect();
    let clippedCount = 0;
    const children = content.querySelectorAll('*');
    for (let i = 0; i < Math.min(children.length, 120); i++) {
      const r = children[i].getBoundingClientRect();
      if (r.width && r.height && (r.right > rect.right + 3 || r.bottom > rect.bottom + 3 ||
          r.left < rect.left - 3 || r.top < rect.top - 3)) clippedCount++;
    }
    const {scrollWidth:scrollW, scrollHeight:scrollH, clientWidth:clientW, clientHeight:clientH} = frame;
    window.parent.postMessage({type:'kds-layout-report', nonce, clippedCount, scrollW, scrollH,
      clientW, clientH, overflowX:scrollW > clientW + 2, overflowY:scrollH > clientH + 2}, '*');
  });
})();`;
