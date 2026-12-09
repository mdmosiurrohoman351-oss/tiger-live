import { App } from '@capacitor/app';
import { StatusBar, Style } from '@capacitor/status-bar';

let handlingBack = false;

async function syncLiveStatusBar() {
  const stage = document.getElementById('liveRoomStage');
  const isVideoRoom = !!stage && !stage.classList.contains('hidden') && stage.classList.contains('live-video-fullscreen');
  try {
    await StatusBar.setOverlaysWebView({ overlay: isVideoRoom });
    await StatusBar.setBackgroundColor({ color: '#050308' });
    await StatusBar.setStyle({ style: Style.Light });
  } catch (error) {
    console.debug('Status bar mode unchanged:', error);
  }
}

function closeTopLayer() {
  const gift = document.getElementById('liveRoomGiftSheet');
  const chat = document.getElementById('liveRoomChatSheet');
  if (gift && !gift.classList.contains('hidden')) {
    gift.classList.add('hidden');
    return true;
  }
  if (chat && !chat.classList.contains('hidden')) {
    chat.classList.add('hidden');
    return true;
  }
  const picker = document.getElementById('tigerLiveModeOverlay');
  if (picker) {
    picker.remove();
    return true;
  }
  return false;
}

async function handleAndroidBack() {
  if (handlingBack) return;
  handlingBack = true;
  try {
    if (closeTopLayer()) return;

    const stage = document.getElementById('liveRoomStage');
    if (stage && !stage.classList.contains('hidden')) {
      if (window.confirm('লাইভ রুম থেকে বের হতে চান?')) {
        if (typeof window.leaveLiveRoom === 'function') await window.leaveLiveRoom();
        await syncLiveStatusBar();
      }
      return;
    }

    const activePage = document.querySelector('#dashboard .app-page.active');
    if (activePage && activePage.id !== 'homePage') {
      if (typeof window.goPage === 'function') window.goPage('homePage');
      try {
        history.replaceState({ ...(history.state || {}), tigerLivePage: 'homePage', tigerLiveApp: true }, '', location.href);
      } catch (_) {}
      return;
    }

    if (window.confirm('TIGER LIVE অ্যাপ থেকে বের হতে চান?')) {
      await App.exitApp();
    }
  } finally {
    setTimeout(() => { handlingBack = false; }, 350);
  }
}

try {
  App.addListener('backButton', handleAndroidBack);
} catch (error) {
  console.error('Android back-button listener failed:', error);
}

const stage = document.getElementById('liveRoomStage');
if (stage && typeof MutationObserver !== 'undefined') {
  const observer = new MutationObserver(() => { void syncLiveStatusBar(); });
  observer.observe(stage, { attributes: true, attributeFilter: ['class'] });
}
void syncLiveStatusBar();

// Camera is intentionally always on for the host's video broadcast.
// The video button is hidden; microphone, chat, gifts and sharing remain available.
const cameraStyle = document.createElement('style');
cameraStyle.id = 'tiger-live-android-camera-control-fix';
cameraStyle.textContent = '#liveCameraButton{display:none!important}';
document.head.appendChild(cameraStyle);
