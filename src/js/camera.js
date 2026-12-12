// Local camera check. The stream is only ever shown back to the person; nothing is uploaded.
// Stage states: idle → starting → live, and back to idle on Stop or any failure.

const $ = s => document.querySelector(s);

const TITLES = { idle: 'Say hi to someone', starting: 'Waking the lens', live: 'Looking good' };

export function wireCamera({ toast, onIdle }) {
  const stage = $('#stage'), video = $('#me'), start = $('#start'), openOut = $('#openOut');
  const mic = $('#mic'), cam = $('#cam'), stopButton = $('#next');
  const idleText = $('#phText').textContent;
  let stream = null, state = 'idle', attempt = 0;

  const toggleLabels = { audio: ['Silence mic', 'Restore mic'], video: ['Hide video', 'Show video'] };

  function setToggle(button, kind, off) {
    button.setAttribute('aria-pressed', String(off));
    const label = toggleLabels[kind][off ? 1 : 0];
    button.setAttribute('aria-label', label);
    button.title = `${label} (${kind === 'audio' ? 'M' : 'V'})`;
  }

  function setState(next, message) {
    state = next;
    stage.dataset.state = next;
    $('#title').textContent = TITLES[next];
    $('#phText').textContent = message ?? idleText;
    start.hidden = next !== 'idle';
    const busy = next !== 'idle';
    stopButton.disabled = !busy;
    stopButton.replaceChildren(...(busy
      ? ['Stop ', Object.assign(document.createElement('kbd'), { textContent: 'Esc' })]
      : ['Skip ', Object.assign(document.createElement('small'), { textContent: 'soon' })]));
    mic.disabled = !(next === 'live' && stream?.getAudioTracks().length);
    cam.disabled = next !== 'live';
    if (next !== 'live') { setToggle(mic, 'audio', false); setToggle(cam, 'video', false); }
    if (next === 'idle') onIdle();
    else $('#sub').textContent = next === 'live' ? 'Visible just to yourself' : 'Answer the browser prompt';
  }

  function release(media) {
    media?.getTracks().forEach(track => track.stop());
  }

  function stop(message) {
    attempt++;
    release(stream);
    stream = null;
    video.srcObject = null;
    setState('idle', message);
  }

  async function begin() {
    openOut.hidden = true;
    if (!navigator.mediaDevices?.getUserMedia) {
      openOut.hidden = false;
      return setState('idle', "Camera support missing. Please switch browsers.");
    }
    const mine = ++attempt;
    setState('starting', 'Say yes when your browser asks for permission.');
    const ask = constraints => navigator.mediaDevices.getUserMedia(constraints);
    let media;
    try {
      // The microphone is optional: if asking for both fails, try the camera alone.
      media = await ask({ video: true, audio: true }).catch(() => ask({ video: true }));
    } catch (error) {
      if (mine !== attempt) return;
      start.textContent = 'Retry';
      return setState('idle', error?.name === 'NotAllowedError'
        ? 'Camera access got blocked. Allow it under site settings, then press Retry.'
        : 'Camera failed to start. Quit whatever else holds the lens, press Retry.');
    }
    if (mine !== attempt) return release(media); // Stop was pressed while the prompt was open
    stream = media;
    video.srcObject = media;
    start.textContent = 'Try my camera';
    setState('live', 'Your picture stays on this device. Calling other people is still being built.');
  }

  function toggle(kind, button) {
    const track = stream?.getTracks().find(t => t.kind === kind);
    if (!track) return;
    track.enabled = !track.enabled;
    setToggle(button, kind, !track.enabled);
  }

  start.addEventListener('click', begin);
  stopButton.addEventListener('click', () => stop());
  mic.addEventListener('click', () => toggle('audio', mic));
  cam.addEventListener('click', () => toggle('video', cam));
  openOut.addEventListener('click', async () => {
    const url = location.origin;
    try {
      if (navigator.share) await navigator.share({ url });
      else { await navigator.clipboard.writeText(url); toast('Web address saved. Try Firefox, Edge or similar.'); }
    } catch { toast(`Visit ${location.host} using a different browser.`); }
  });

  // Esc stops, M mutes, V hides the camera. Ignored while typing or while a sheet is open.
  addEventListener('keydown', e => {
    if (document.querySelector('dialog[open]') || e.target.matches?.('input, textarea') || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'Escape' && state !== 'idle') stop();
    else if (e.key.toLowerCase() === 'm' && !mic.disabled) mic.click();
    else if (e.key.toLowerCase() === 'v' && !cam.disabled) cam.click();
  });
}
