function padZero(num) {
  return num < 10 ? '0' + num : String(num);
}

function getStorage(key, fallback) {
  try {
    var val = localStorage.getItem(key);
    return val !== null ? val : fallback;
  } catch (e) {
    return fallback;
  }
}

function setStorage(key, val) {
  try {
    localStorage.setItem(key, val);
  } catch (e) {}
}

// ==========================================
// 1. 시계 & 일주기 자동 다크모드
// ==========================================
var manualDarkOverride = null;
var themeBtn = document.getElementById('theme-toggle');

function applyTheme(isDark) {
  if (isDark) {
    document.body.className = 'dark';
    themeBtn.textContent = '라이트';
  } else {
    document.body.className = '';
    themeBtn.textContent = '다크';
  }
}

function checkAutoTheme(hour) {
  if (manualDarkOverride !== null) {
    applyTheme(manualDarkOverride);
    return;
  }
  applyTheme(hour >= 21 || hour < 7);
}

themeBtn.onclick = function () {
  var isDark = (document.body.className === 'dark');
  manualDarkOverride = !isDark;
  applyTheme(manualDarkOverride);
};

function updateClock() {
  var now = new Date();
  var days = ['일', '월', '화', '수', '목', '금', '토'];
  var dateStr = now.getFullYear() + '년 ' + (now.getMonth() + 1) + '월 ' + now.getDate() + '일 (' + days[now.getDay()] + ')';
  var timeStr = padZero(now.getHours()) + ':' + padZero(now.getMinutes()) + ':' + padZero(now.getSeconds());

  document.getElementById('date-display').textContent = dateStr;
  document.getElementById('time-display').textContent = timeStr;

  if (now.getSeconds() === 0) {
    checkAutoTheme(now.getHours());
  }
}

checkAutoTheme(new Date().getHours());
updateClock();
setInterval(updateClock, 1000);

// ==========================================
// 2. 실시간 날씨 (Open-Meteo)
// ==========================================
var citySelect = document.getElementById('city-select');
var savedCity = getStorage('homeHubCity', '');
if (savedCity) {
  citySelect.value = savedCity;
}

function getWeatherInfo(code) {
  if (code === 0) return { icon: '☀️', text: '맑음' };
  if (code >= 1 && code <= 3) return { icon: '⛅', text: '구름/흐림' };
  if (code === 45 || code === 48) return { icon: '🌫️', text: '안개' };
  if (code >= 51 && code <= 67) return { icon: '🌧️', text: '비' };
  if (code >= 71 && code <= 77) return { icon: '❄️', text: '눈' };
  if (code >= 80 && code <= 82) return { icon: '🌦️', text: '소나기' };
  if (code >= 95) return { icon: '⛈️', text: '뇌우' };
  return { icon: '🌡️', text: '기상' };
}

function fetchWeather() {
  var coords = citySelect.value.split(',');
  var url = 'https://api.open-meteo.com/v1/forecast?latitude=' + coords[0] +
            '&longitude=' + coords[1] +
            '&current_weather=true&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=Asia%2FSeoul';

  document.getElementById('weather-desc').textContent = '갱신 중...';

  var xhr = new XMLHttpRequest();
  xhr.open('GET', url, true);
  xhr.onreadystatechange = function () {
    if (xhr.readyState === 4 && xhr.status === 200) {
      try {
        var data = JSON.parse(xhr.responseText);
        var info = getWeatherInfo(data.current_weather.weathercode);
        document.getElementById('weather-icon').textContent = info.icon;
        document.getElementById('weather-temp').textContent = Math.round(data.current_weather.temperature) + '°';
        document.getElementById('weather-desc').textContent = info.text;

        var minT = Math.round(data.daily.temperature_2m_min[0]);
        var maxT = Math.round(data.daily.temperature_2m_max[0]);
        var rain = data.daily.precipitation_probability_max[0];
        document.getElementById('weather-minmax').textContent = minT + '° / ' + maxT + '°';
        document.getElementById('weather-rain').textContent = (rain !== null ? rain : 0) + '%';

        var now = new Date();
        document.getElementById('weather-updated').textContent = padZero(now.getHours()) + ':' + padZero(now.getMinutes()) + ' 기준';
      } catch (e) {
        document.getElementById('weather-desc').textContent = '데이터 오류';
      }
    }
  };
  xhr.send();
}

citySelect.onchange = function () {
  setStorage('homeHubCity', citySelect.value);
  fetchWeather();
};
document.getElementById('weather-refresh').onclick = fetchWeather;
fetchWeather();
setInterval(fetchWeather, 60 * 60 * 1000);

// ==========================================
// 3. 뽀모도로 집중 타이머
// ==========================================
var pomoSeconds = 25 * 60;
var selectedMinutes = 25;
var currentMode = 'focus';
var pomoInterval = null;
var isRunning = false;
var completedSessions = parseInt(getStorage('homeHubPomoCount', '0'), 10);

var timerDisplay = document.getElementById('pomo-timer');
var statusDisplay = document.getElementById('pomo-status');
var startBtn = document.getElementById('pomo-start');
var countBadge = document.getElementById('pomo-count');
var modeBtns = document.querySelectorAll('.mode-btn');

countBadge.textContent = '완료 ' + completedSessions + '회';

function updatePomoDisplay() {
  var mins = Math.floor(pomoSeconds / 60);
  var secs = pomoSeconds % 60;
  timerDisplay.textContent = padZero(mins) + ':' + padZero(secs);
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
  startBtn.textContent = '시작';
}

function startTimerWithMinutes(mins, mode) {
  stopTimer();
  if (mins && mins > 0) {
    selectedMinutes = mins;
    currentMode = mode || 'focus';
    pomoSeconds = selectedMinutes * 60;
    updatePomoDisplay();
  }
  isRunning = true;
  startBtn.textContent = '일시정지';
  statusDisplay.textContent = (currentMode === 'focus') ? '집중 진행 중...' : '휴식 진행 중...';

  pomoInterval = setInterval(function () {
    if (pomoSeconds > 0) {
      pomoSeconds--;
      updatePomoDisplay();
    } else {
      stopTimer();
      playBeep();
      if (currentMode === 'focus') {
        completedSessions++;
        setStorage('homeHubPomoCount', completedSessions);
        countBadge.textContent = '완료 ' + completedSessions + '회';
        statusDisplay.textContent = '집중 완료! 휴식하세요.';
      } else {
        statusDisplay.textContent = '휴식 종료!';
      }
    }
  }, 1000);
}

startBtn.onclick = function () {
  if (isRunning) {
    stopTimer();
    statusDisplay.textContent = '일시정지됨';
  } else {
    startTimerWithMinutes(null, currentMode);
  }
};

document.getElementById('pomo-reset').onclick = function () {
  stopTimer();
  pomoSeconds = selectedMinutes * 60;
  statusDisplay.textContent = (currentMode === 'focus') ? '집중 준비' : '휴식 준비';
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
    statusDisplay.textContent = (currentMode === 'focus') ? '집중 준비' : '휴식 준비';
    updatePomoDisplay();
  };
}

// ==========================================
// 4. 빠른 메모
// ==========================================
var memoInput = document.getElementById('memo-input');
var memoStatus = document.getElementById('memo-status');
memoInput.value = getStorage('homeHubMemo', '');

memoInput.onkeyup = function () {
  setStorage('homeHubMemo', memoInput.value);
  memoStatus.textContent = '저장됨';
};

document.getElementById('memo-clear').onclick = function () {
  memoInput.value = '';
  setStorage('homeHubMemo', '');
  memoStatus.textContent = '비워짐';
};

function appendMemoText(newText) {
  if (!newText) return;
  var current = memoInput.value;
  var prefix = current.length > 0 ? '\n- ' : '- ';
  memoInput.value = current + prefix + newText;
  setStorage('homeHubMemo', memoInput.value);
  memoStatus.textContent = 'AI 추가됨';
}

// ==========================================
// 5. 자주 타는 버스 정류장 2곳 도착 알림
// ==========================================
function fetchSingleStop(stopIndex, stopName, nodeId) {
  var titleEl = document.getElementById('stop' + stopIndex + '-title');
  var infoEl = document.getElementById('stop' + stopIndex + '-info');
  var apiKey = getStorage('cfgBusKey', '');
  var cityCode = getStorage('cfgCityCode', '');
  var filterStr = getStorage('cfgBusFilter', '');

  titleEl.textContent = stopName || ('정류장 ' + stopIndex);

  if (!apiKey || !cityCode || !nodeId) {
    infoEl.textContent = '[설정]에서 인증키, 도시코드, 정류장 ID를 입력하세요.';
    return;
  }

  infoEl.textContent = '도착 정보 조회 중...';

  var encodedKey = apiKey.indexOf('%') !== -1 ? apiKey : encodeURIComponent(apiKey);
  var url = 'https://apis.data.go.kr/1613000/ArvlInfoInqireService/getSttnAcctoArvlPrearngeInfoList' +
            '?serviceKey=' + encodedKey +
            '&pageNo=1&numOfRows=15&_type=json' +
            '&cityCode=' + encodeURIComponent(cityCode) +
            '&nodeId=' + encodeURIComponent(nodeId);

  var xhr = new XMLHttpRequest();
  xhr.open('GET', url, true);
  xhr.onreadystatechange = function () {
    if (xhr.readyState === 4) {
      if (xhr.status === 200) {
        try {
          var data = JSON.parse(xhr.responseText);
          var body = data.response && data.response.body;
          if (!body || !body.items || !body.items.item) {
            infoEl.textContent = '현재 도착 예정 버스가 없습니다.';
            return;
          }

          var items = body.items.item;
          if (!(items instanceof Array)) {
            items = [items];
          }

          items.sort(function (a, b) {
            return parseInt(a.arrtime, 10) - parseInt(b.arrtime, 10);
          });

          var filters = [];
          if (filterStr) {
            var rawFilters = filterStr.split(',');
            for (var k = 0; k < rawFilters.length; k++) {
              var trimmed = rawFilters[k].replace(/^\s+|\s+$/g, '');
              if (trimmed) filters.push(trimmed);
            }
          }

          var resultList = [];
          for (var i = 0; i < items.length; i++) {
            var routeNo = String(items[i].routeno);
            if (filters.length > 0 && filters.indexOf(routeNo) === -1) {
              continue;
            }
            var mins = Math.max(1, Math.round(parseInt(items[i].arrtime, 10) / 60));
            var prevCnt = items[i].arrprevstationcnt;
            resultList.push(routeNo + '번: ' + mins + '분 후 (' + prevCnt + '정거장 전)');
            if (resultList.length >= 3) break;
          }

          if (resultList.length === 0) {
            infoEl.textContent = '설정된 노선의 도착 예정 버스가 없습니다.';
          } else {
            infoEl.textContent = resultList.join('  |  ');
          }
        } catch (e) {
          infoEl.textContent = '응답 해석 오류 (인증키 형식 확인 필요)';
        }
      } else {
        infoEl.textContent = '조회 실패 (HTTP ' + xhr.status + ')';
      }
    }
  };
  xhr.send();
}

function refreshAllBuses() {
  fetchSingleStop(1, getStorage('cfgStop1Name', '정류장 1'), getStorage('cfgStop1Id', ''));
  fetchSingleStop(2, getStorage('cfgStop2Name', '정류장 2'), getStorage('cfgStop2Id', ''));
  var now = new Date();
  document.getElementById('bus-updated').textContent = padZero(now.getHours()) + ':' + padZero(now.getMinutes()) + ' 갱신됨';
}

document.getElementById('bus-refresh-btn').onclick = refreshAllBuses;
document.getElementById('bus-sample-btn').onclick = function () {
  document.getElementById('stop1-title').textContent = '집 앞 정류장 (샘플)';
  document.getElementById('stop1-info').textContent = '302번: 3분 후 (2정거장 전)  |  급행1번: 8분 후 (5정거장 전)';
  document.getElementById('stop2-title').textContent = '학교 방면 정류장 (샘플)';
  document.getElementById('stop2-info').textContent = '순환2-1번: 5분 후 (3정거장 전)  |  410번: 12분 후 (7정거장 전)';
};

refreshAllBuses();
setInterval(refreshAllBuses, 60 * 1000);

// ==========================================
// 6. Gemini AI 음성 및 텍스트 명령 제어 (400/404 오류 보완)
// ==========================================
var aiStatus = document.getElementById('ai-status');
var aiTextInput = document.getElementById('ai-text-input');
var aiVoiceBtn = document.getElementById('ai-voice-btn');
var cachedGeminiModel = '';

var SYSTEM_INSTRUCTION =
  '너는 홈 대시보드 제어 AI다. 사용자의 요청을 분석해 반드시 아래 JSON 형식으로만 응답하라. 다른 설명은 쓰지 마라.\n' +
  '{"timer_action":"start|stop|reset|none","timer_minutes":숫자,"timer_mode":"focus|break","theme_action":"dark|light|none","memo_append":"추가할 텍스트 또는 빈문자열","bus_refresh":true|false,"reply":"사용자에게 보여줄 짧은 한국어 확인 메시지"}';

function executeAiCommand(cmdObj) {
  if (cmdObj.timer_action === 'start') {
    startTimerWithMinutes(cmdObj.timer_minutes || selectedMinutes, cmdObj.timer_mode || 'focus');
  } else if (cmdObj.timer_action === 'stop') {
    stopTimer();
    statusDisplay.textContent = 'AI에 의해 일시정지됨';
  } else if (cmdObj.timer_action === 'reset') {
    stopTimer();
    pomoSeconds = selectedMinutes * 60;
    updatePomoDisplay();
    statusDisplay.textContent = 'AI에 의해 리셋됨';
  }

  if (cmdObj.theme_action === 'dark') {
    manualDarkOverride = true;
    applyTheme(true);
  } else if (cmdObj.theme_action === 'light') {
    manualDarkOverride = false;
    applyTheme(false);
  }

  if (cmdObj.memo_append) {
    appendMemoText(cmdObj.memo_append);
  }

  if (cmdObj.bus_refresh) {
    refreshAllBuses();
  }

  aiStatus.textContent = 'AI 실행 완료: ' + (cmdObj.reply || '명령을 처리했습니다.');
}

function resolveActiveModel(apiKey, callback) {
  if (cachedGeminiModel) {
    callback(cachedGeminiModel);
    return;
  }

  var listUrl = 'https://generativelanguage.googleapis.com/v1beta/models?key=' + encodeURIComponent(apiKey);
  var xhr = new XMLHttpRequest();
  xhr.open('GET', listUrl, true);
  xhr.onreadystatechange = function () {
    if (xhr.readyState === 4) {
      if (xhr.status === 200) {
        try {
          var data = JSON.parse(xhr.responseText);
          var models = data.models || [];
          var chosen = '';
          for (var i = 0; i < models.length; i++) {
            var mName = models[i].name || '';
            var methods = models[i].supportedGenerationMethods || [];
            if (
              mName.indexOf('flash') !== -1 &&
              mName.indexOf('image') === -1 &&
              mName.indexOf('tts') === -1 &&
              mName.indexOf('audio') === -1 &&
              mName.indexOf('embedding') === -1 &&
              methods.indexOf('generateContent') !== -1
            ) {
              chosen = mName;
              break;
            }
          }
          if (!chosen && models.length > 0) {
            for (var j = 0; j < models.length; j++) {
              var jName = models[j].name || '';
              var jMethods = models[j].supportedGenerationMethods || [];
              if (
                jName.indexOf('image') === -1 &&
                jName.indexOf('tts') === -1 &&
                jMethods.indexOf('generateContent') !== -1
              ) {
                chosen = jName;
                break;
              }
            }
          }
          if (chosen) {
            cachedGeminiModel = chosen;
            callback(chosen);
          } else {
            aiStatus.textContent = '사용 가능한 일반 Gemini 모델을 찾지 못했습니다.';
          }
        } catch (e) {
          aiStatus.textContent = '모델 목록 해석 실패';
        }
      } else {
        aiStatus.textContent = '모델 조회 실패 (코드 ' + xhr.status + '): API 키를 다시 확인하세요.';
      }
    }
  };
  xhr.send();
}

function sendToGemini(textPrompt, audioBase64, audioMimeType) {
  var apiKey = getStorage('cfgGeminiKey', '');
  if (!apiKey) {
    aiStatus.textContent = '오류: 우측 상단 [설정]에서 Gemini API 키를 먼저 입력하세요.';
    return;
  }

  aiStatus.textContent = 'Gemini AI 모델 연결 및 명령 분석 중...';

  resolveActiveModel(apiKey, function (modelName) {
    var parts = [{ text: SYSTEM_INSTRUCTION }];
    if (textPrompt) {
      parts.push({ text: '사용자 명령: ' + textPrompt });
    }
    if (audioBase64) {
      var cleanMime = (audioMimeType || 'audio/webm').split(';')[0];
      parts.push({
        inline_data: {
          mime_type: cleanMime,
          data: audioBase64
        }
      });
      parts.push({ text: '위 음성 명령을 듣고 JSON으로 응답하라.' });
    }

    var payload = {
      contents: [{ parts: parts }],
      generationConfig: {
        temperature: 0.1
      }
    };

    var url = 'https://generativelanguage.googleapis.com/v1beta/' + modelName + ':generateContent?key=' + encodeURIComponent(apiKey);
    var xhr = new XMLHttpRequest();
    xhr.open('POST', url, true);
    xhr.setRequestHeader('Content-Type', 'application/json');

    xhr.onreadystatechange = function () {
      if (xhr.readyState === 4) {
        if (xhr.status === 200) {
          try {
            var res = JSON.parse(xhr.responseText);
            var rawText = res.candidates[0].content.parts[0].text;
            rawText = rawText.replace(/```json/g, '').replace(/```/g, '').replace(/^\s+|\s+$/g, '');
            var cmdObj = JSON.parse(rawText);
            executeAiCommand(cmdObj);
          } catch (e) {
            aiStatus.textContent = 'AI 응답 해석 실패: 다시 시도해 주세요.';
          }
        } else {
          cachedGeminiModel = '';
          var errMsg = '';
          try {
            var errObj = JSON.parse(xhr.responseText);
            if (errObj.error && errObj.error.message) {
              errMsg = ' / ' + errObj.error.message;
            }
          } catch (e) {}
          aiStatus.textContent = 'Gemini API 오류 (코드 ' + xhr.status + '): ' + modelName + errMsg;
        }
      }
    };
    xhr.send(JSON.stringify(payload));
  });
}

document.getElementById('ai-send-btn').onclick = function () {
  var txt = aiTextInput.value.replace(/^\s+|\s+$/g, '');
  if (!txt) return;
  aiTextInput.value = '';
  sendToGemini(txt, null, null);
};

aiTextInput.onkeydown = function (e) {
  if (e.keyCode === 13) {
    document.getElementById('ai-send-btn').onclick();
  }
};

// 음성 녹음 제어 (Push-to-Talk)
var mediaRecorder = null;
var audioChunks = [];
var isRecording = false;

aiVoiceBtn.onclick = function () {
  if (isRecording && mediaRecorder) {
    mediaRecorder.stop();
    isRecording = false;
    aiVoiceBtn.className = 'btn btn-voice';
    aiVoiceBtn.textContent = '🎤 음성명령';
    return;
  }

  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    aiStatus.textContent = '이 브라우저는 직접 녹음을 지원하지 않습니다. 오른쪽 입력창의 키보드 마이크를 이용하세요.';
    return;
  }

  navigator.mediaDevices.getUserMedia({ audio: true })
    .then(function (stream) {
      audioChunks = [];
      mediaRecorder = new MediaRecorder(stream);

      mediaRecorder.ondataavailable = function (event) {
        if (event.data && event.data.size > 0) {
          audioChunks.push(event.data);
        }
      };

      mediaRecorder.onstop = function () {
        var tracks = stream.getTracks();
        for (var i = 0; i < tracks.length; i++) {
          tracks[i].stop();
        }
        var mimeType = mediaRecorder.mimeType || 'audio/webm';
        var audioBlob = new Blob(audioChunks, { type: mimeType });
        var reader = new FileReader();
        reader.onloadend = function () {
          var base64Data = reader.result.split(',')[1];
          sendToGemini(null, base64Data, mimeType);
        };
        reader.readAsDataURL(audioBlob);
      };

      mediaRecorder.start();
      isRecording = true;
      aiVoiceBtn.className = 'btn btn-voice recording';
      aiVoiceBtn.textContent = '⏹️ 말하기 완료';
      aiStatus.textContent = '듣고 있습니다... 말씀 후 [말하기 완료]를 누르세요.';
    })
    .catch(function () {
      aiStatus.textContent = '마이크 권한이 거부되었거나 지원되지 않습니다. 키보드 마이크를 이용하세요.';
    });
};

// ==========================================
// 7. 설정 모달 저장 및 불러오기
// ==========================================
var settingsModal = document.getElementById('settings-modal');

document.getElementById('open-settings').onclick = function () {
  document.getElementById('cfg-gemini-key').value = getStorage('cfgGeminiKey', '');
  document.getElementById('cfg-bus-key').value = getStorage('cfgBusKey', '');
  document.getElementById('cfg-city-code').value = getStorage('cfgCityCode', '22');
  document.getElementById('cfg-bus-filter').value = getStorage('cfgBusFilter', '');
  document.getElementById('cfg-stop1-name').value = getStorage('cfgStop1Name', '');
  document.getElementById('cfg-stop1-id').value = getStorage('cfgStop1Id', '');
  document.getElementById('cfg-stop2-name').value = getStorage('cfgStop2Name', '');
  document.getElementById('cfg-stop2-id').value = getStorage('cfgStop2Id', '');
  settingsModal.style.display = 'block';
};

document.getElementById('close-settings').onclick = function () {
  settingsModal.style.display = 'none';
};

document.getElementById('save-settings').onclick = function () {
  setStorage('cfgGeminiKey', document.getElementById('cfg-gemini-key').value.replace(/^\s+|\s+$/g, ''));
  setStorage('cfgBusKey', document.getElementById('cfg-bus-key').value.replace(/^\s+|\s+$/g, ''));
  setStorage('cfgCityCode', document.getElementById('cfg-city-code').value.replace(/^\s+|\s+$/g, ''));
  setStorage('cfgBusFilter', document.getElementById('cfg-bus-filter').value.replace(/^\s+|\s+$/g, ''));
  setStorage('cfgStop1Name', document.getElementById('cfg-stop1-name').value.replace(/^\s+|\s+$/g, ''));
  setStorage('cfgStop1Id', document.getElementById('cfg-stop1-id').value.replace(/^\s+|\s+$/g, ''));
  setStorage('cfgStop2Name', document.getElementById('cfg-stop2-name').value.replace(/^\s+|\s+$/g, ''));
  setStorage('cfgStop2Id', document.getElementById('cfg-stop2-id').value.replace(/^\s+|\s+$/g, ''));

  cachedGeminiModel = '';
  settingsModal.style.display = 'none';
  aiStatus.textContent = '설정이 저장되었습니다.';
  refreshAllBuses();
};

if (getStorage('cfgGeminiKey', '')) {
  aiStatus.textContent = 'Gemini AI 준비 완료 (음성 또는 텍스트로 명령하세요)';
}
