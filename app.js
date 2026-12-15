// 유틸리티: 2자리 숫자 맞추기 (padStart 대체)
function padZero(num) {
  return num < 10 ? '0' + num : String(num);
}

// ==========================================
// 1. 실시간 시계 & 일주기 자동 다크모드
// ==========================================
var manualDarkOverride = null; // null: 자동모드, true/false: 수동고정
var themeBtn = document.getElementById('theme-toggle');
var autoBadge = document.getElementById('auto-theme-badge');

function applyTheme(isDark) {
  if (isDark) {
    document.body.className = 'dark';
    themeBtn.innerHTML = '라이트모드';
  } else {
    document.body.className = '';
    themeBtn.innerHTML = '다크모드';
  }
}

function checkAutoTheme(hour) {
  if (manualDarkOverride !== null) {
    autoBadge.innerHTML = '수동고정';
    applyTheme(manualDarkOverride);
    return;
  }
  autoBadge.innerHTML = '자동야간 ON';
  // 밤 21시 이상 또는 아침 7시 미만이면 다크모드
  var isNight = (hour >= 21 || hour < 7);
  applyTheme(isNight);
}

themeBtn.onclick = function () {
  var isCurrentlyDark = (document.body.className === 'dark');
  if (manualDarkOverride === null) {
    manualDarkOverride = !isCurrentlyDark;
  } else {
    // 수동 상태에서 한 번 더 누르면 자동 모드로 복귀
    manualDarkOverride = null;
  }
  checkAutoTheme(new Date().getHours());
};

function updateClock() {
  var now = new Date();
  var days = ['일요일', '월요일', '화요일', '수요일', '목요일', '금요일', '토요일'];
  var dateStr = now.getFullYear() + '년 ' + (now.getMonth() + 1) + '월 ' + now.getDate() + '일 ' + days[now.getDay()];
  var timeStr = padZero(now.getHours()) + ':' + padZero(now.getMinutes()) + ':' + padZero(now.getSeconds());

  document.getElementById('date-display').innerHTML = dateStr;
  document.getElementById('time-display').innerHTML = timeStr;

  // 매분 0초마다 자동 테마 시간대 체크
  if (now.getSeconds() === 0) {
    checkAutoTheme(now.getHours());
  }
}

checkAutoTheme(new Date().getHours());
updateClock();
setInterval(updateClock, 1000);

// ==========================================
// 2. 실시간 날씨 (XMLHttpRequest 사용)
// ==========================================
var citySelect = document.getElementById('city-select');
try {
  var savedCity = localStorage.getItem('homeHubCity');
  if (savedCity) {
    citySelect.value = savedCity;
  }
} catch (e) {}

function getWeatherInfo(code) {
  if (code === 0) return { icon: '☀️', text: '맑음' };
  if (code >= 1 && code <= 3) return { icon: '⛅', text: '구름 조금 / 흐림' };
  if (code === 45 || code === 48) return { icon: '🌫️', text: '안개' };
  if (code >= 51 && code <= 67) return { icon: '🌧️', text: '비 / 이슬비' };
  if (code >= 71 && code <= 77) return { icon: '❄️', text: '눈' };
  if (code >= 80 && code <= 82) return { icon: '🌦️', text: '소나기' };
  if (code >= 95) return { icon: '⛈️', text: '뇌우' };
  return { icon: '🌡️', text: '기상 정보' };
}

function fetchWeather() {
  var coords = citySelect.value.split(',');
  var url = 'https://api.open-meteo.com/v1/forecast?latitude=' + coords[0] +
            '&longitude=' + coords[1] +
            '&current_weather=true&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=Asia%2FSeoul';

  document.getElementById('weather-desc').innerHTML = '갱신 중...';

  var xhr = new XMLHttpRequest();
  xhr.open('GET', url, true);
  xhr.onreadystatechange = function () {
    if (xhr.readyState === 4) {
      if (xhr.status === 200) {
        try {
          var data = JSON.parse(xhr.responseText);
          var current = data.current_weather;
          var daily = data.daily;
          var info = getWeatherInfo(current.weathercode);

          document.getElementById('weather-icon').innerHTML = info.icon;
          document.getElementById('weather-temp').innerHTML = Math.round(current.temperature) + '°';
          document.getElementById('weather-desc').innerHTML = info.text;

          var minT = Math.round(daily.temperature_2m_min[0]);
          var maxT = Math.round(daily.temperature_2m_max[0]);
          var rain = daily.precipitation_probability_max[0];

          document.getElementById('weather-minmax').innerHTML = minT + '° / ' + maxT + '°';
          document.getElementById('weather-rain').innerHTML = (rain !== null ? rain : 0) + '%';

          var now = new Date();
          document.getElementById('weather-updated').innerHTML = padZero(now.getHours()) + ':' + padZero(now.getMinutes()) + ' 기준';
        } catch (err) {
          document.getElementById('weather-desc').innerHTML = '데이터 파싱 오류';
        }
      } else {
        document.getElementById('weather-desc').innerHTML = '날씨 연결 실패';
      }
    }
  };
  xhr.send();
}

citySelect.onchange = function () {
  try {
    localStorage.setItem('homeHubCity', citySelect.value);
  } catch (e) {}
  fetchWeather();
};

document.getElementById('weather-refresh').onclick = fetchWeather;

fetchWeather();
// 1GB 램 부담을 줄이기 위해 1시간 간격 자동 갱신
setInterval(fetchWeather, 60 * 60 * 1000);

// ==========================================
// 3. 뽀모도로 타이머
// ==========================================
var pomoSeconds = 25 * 60;
var selectedMinutes = 25;
var currentMode = 'focus';
var pomoInterval = null;
var isRunning = false;
var completedSessions = 0;

try {
  completedSessions = parseInt(localStorage.getItem('homeHubPomoCount') || '0', 10);
} catch (e) {}

var timerDisplay = document.getElementById('pomo-timer');
var statusDisplay = document.getElementById('pomo-status');
var startBtn = document.getElementById('pomo-start');
var resetBtn = document.getElementById('pomo-reset');
var countBadge = document.getElementById('pomo-count');
var modeBtns = document.querySelectorAll('.mode-btn');

countBadge.innerHTML = '완료 ' + completedSessions + '회';

function updatePomoDisplay() {
  var mins = Math.floor(pomoSeconds / 60);
  var secs = pomoSeconds % 60;
  timerDisplay.innerHTML = padZero(mins) + ':' + padZero(secs);
}

function playBeep() {
  try {
    var AudioCtx = window.AudioContext || window.webkitAudioContext;
    var ctx = new AudioCtx();
    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 880;
    gain.gain.value = 0.2;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(0);
    setTimeout(function () {
      osc.stop(0);
      ctx.close();
    }, 400);
  } catch (e) {}
}

function stopTimer() {
  if (pomoInterval !== null) {
    clearInterval(pomoInterval);
    pomoInterval = null;
  }
  isRunning = false;
  startBtn.innerHTML = '시작';
}

startBtn.onclick = function () {
  if (isRunning) {
    stopTimer();
    statusDisplay.innerHTML = '일시정지됨';
    return;
  }

  isRunning = true;
  startBtn.innerHTML = '일시정지';
  statusDisplay.innerHTML = (currentMode === 'focus') ? '집중 진행 중...' : '휴식 진행 중...';

  pomoInterval = setInterval(function () {
    if (pomoSeconds > 0) {
      pomoSeconds--;
      updatePomoDisplay();
    } else {
      stopTimer();
      playBeep();
      if (currentMode === 'focus') {
        completedSessions++;
        try {
          localStorage.setItem('homeHubPomoCount', completedSessions);
        } catch (e) {}
        countBadge.innerHTML = '완료 ' + completedSessions + '회';
        statusDisplay.innerHTML = '집중 완료! 휴식하세요.';
      } else {
        statusDisplay.innerHTML = '휴식 종료!';
      }
    }
  }, 1000);
};

resetBtn.onclick = function () {
  stopTimer();
  pomoSeconds = selectedMinutes * 60;
  statusDisplay.innerHTML = (currentMode === 'focus') ? '집중 준비' : '휴식 준비';
  updatePomoDisplay();
};

for (var i = 0; i < modeBtns.length; i++) {
  modeBtns[i].onclick = function () {
    for (var j = 0; j < modeBtns.length; j++) {
      modeBtns[j].className = 'mode-btn';
    }
    this.className = 'mode-btn active';

    stopTimer();
    selectedMinutes = parseInt(this.getAttribute('data-minutes'), 10);
    currentMode = this.getAttribute('data-mode');
    pomoSeconds = selectedMinutes * 60;
    statusDisplay.innerHTML = (currentMode === 'focus') ? '집중 준비' : '휴식 준비';
    updatePomoDisplay();
  };
}

// ==========================================
// 4. 빠른 메모 자동 저장
// ==========================================
var memoInput = document.getElementById('memo-input');
var memoStatus = document.getElementById('memo-status');

try {
  memoInput.value = localStorage.getItem('homeHubMemo') || '';
} catch (e) {}

memoInput.onkeyup = function () {
  try {
    localStorage.setItem('homeHubMemo', memoInput.value);
    memoStatus.innerHTML = '저장됨';
  } catch (e) {
    memoStatus.innerHTML = '저장 불가';
  }
};