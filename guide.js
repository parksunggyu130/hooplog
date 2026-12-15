// 앱 설명서 (#/guide/쪽). 설정 화면에서 연다. 공개 주소에 올라가는 파일이므로 암호나 이름을 적지 않는다.
var GI = {
  ball: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3v18M6 5.5c3 3.5 3 9.5 0 13M18 5.5c-3 3.5-3 9.5 0 13"/>',
  cloud: '<path d="M7 18a4 4 0 0 1-.5-8A6 6 0 0 1 18 9a4.5 4.5 0 0 1-.5 9z"/>', phone: '<rect x="7" y="2.5" width="10" height="19" rx="2"/><path d="M11 18.5h2"/>',
  cal: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>', lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>', box: '<path d="M4 8h16v12H4zM3 4h18v4H3zM10 12h4"/>',
  robot: '<rect x="5" y="8" width="14" height="11" rx="2"/><path d="M12 8V4M9 13h.01M15 13h.01M9.5 16h5M2.5 12v4M21.5 12v4"/>', sync: '<path d="M4 12a8 8 0 0 1 14-5l2 2M20 4v5h-5M20 12a8 8 0 0 1-14 5l-2-2M4 20v-5h5"/>'
};
function gi(k, c) { return '<span class="gi ' + c + '">' + svg(GI[k] || IC[k], 24) + '</span>'; }
function gRow(k, c, t, d) { return '<div class="grow">' + gi(k, c) + '<div><b>' + t + '</b><p>' + d + '</p></div></div>'; }
function gArrow(t) { return '<div class="garr">' + svg('<path d="M12 4v16M6 14l6 6 6-6"/>', 20) + '<span>' + t + '</span></div>'; }
function gSteps(xs) { return '<ol class="gst">' + xs.map(function (x) { return '<li><div><b>' + x[0] + '</b><p>' + x[1] + '</p></div></li>'; }).join('') + '</ol>'; }
function gFacts(xs) { return '<dl class="gdl">' + xs.map(function (x) { return '<div><dt>' + x[0] + '</dt><dd>' + x[1] + '</dd></div>'; }).join('') + '</dl>'; }
function gAsk(q, a) { return '<details class="card"><summary>' + q + '</summary><p>' + a + '</p></details>'; }

var GUIDE_ALL = [
  ['한눈에 보기', '기록은 이렇게 앱으로 와요', function () {
    return '<div class="card">' + gRow('ball', 'k', '연맹 · 협회 사이트', '중학교 경기 기록지가 올라와요') + gArrow('매일 아침 6시쯤') + gRow('cloud', 'o', 'GitHub', '기록을 모으고 암호로 잠가 보관해요') + gArrow('중등 화면을 볼 때') + gRow('phone', 'b', '휴대폰 앱', '암호를 풀어서 보여 줘요') + '</div>' +
      (family() ? '<div class="card">' + gRow('cal', 'g', '메신져 달력', '내가 넣은 대회 일정') + gArrow('앱을 열 때') + gRow('phone', 'b', '휴대폰 앱', '대회 이름과 날짜만 가져와요') + '</div>' : '') + '<p class="gnote">집에 있는 PC가 꺼져 있어도 매일 새 기록을 모아요.</p>';
  }],
  ['두 가지 기록', '우리 아이는 내가 적고, 초·중·고 대회 기록은 저절로 들어와요', function () {
    return '<div class="card"><h2 style="color:var(--acc)">초등 · 직접 입력</h2>' + gFacts([['넣는 사람', '경기가 끝난 뒤 내가'], ['있는 곳', '이 휴대폰 안에만'], ['휴대폰을 바꾸면', '백업 파일로 옮겨요']]) + '</div>' +
      '<div class="card"><h2 style="color:#1D4ED8">자동 수집 (초·중·고 남녀, 초등 클럽)</h2>' + gFacts([['어떤 기록', '협회·연맹 대회의 학교 농구부와 클럽 팀 기록'], ['넣는 사람', 'GitHub가 매일 자동으로'], ['있는 곳', 'GitHub에 암호로 잠가서'], ['휴대폰을 바꾸면', '암호만 다시 넣어요']]) + '</div><p class="gnote">초등 기록은 휴대폰에만 있으니 가끔 백업해 주세요.</p><a class="btn line" href="#/set">백업하러 가기</a>';
  }],
  ['매일 모으기', 'GitHub의 로봇이 아침마다 일해요', function () {
    var y = M && Math.max.apply(null, M.cups.map(function (c) { return c.y; })), cnt = function (d) { return M ? ix(y, d).games.length : 0; };
    return '<div class="card">' + gSteps([['찾기', '연맹과 협회에서 모든 부문의 새 경기를 찾아요'], ['읽기', '기록지 PDF에서 선수 기록을 읽어요. 사진으로만 올라온 기록지는 글자를 알아봐서 읽어요'], ['검산', '선수 합계가 팀 합계와 맞는지 봐요'], ['잠그기', '전체 기록을 암호로 잠가요'], ['올리기', '바뀐 기록이 있을 때만 올려요']]) + '</div>' +
      (M ? '<div class="dark"><b>' + y + '년에 모은 기록</b><div class="stats">' + stat(M.cups.filter(function (c) { return c.y === y; }).length, '대회') + stat(DV.filter(function (x) { return cnt(x[0]); }).length, '부문') + stat(DV.reduce(function (n, x) { return n + cnt(x[0]); }, 0), '경기') + '</div></div>' : '') +
      '<div class="card"><h2>GitHub가 하는 일</h2>' + gRow('box', 'o', '보관함', '앱과 잠근 기록을 넣어 두어요') + gRow('globe', 'b', '홈페이지', '아이폰용 앱 주소를 만들고 새 기록을 내줘요') + gRow('robot', 'g', '로봇', '매일 기록을 모아요') + '</div>';
  }],
  ['새 버전 받기', '새 기록은 저절로, 새 기능만 조금 달라요', function () {
    return '<div class="card"><h2>안드로이드</h2>' + gFacts([['새 기록', '저절로 받아요'], ['새 기능', '새 설치 파일을 덮어 설치해요'], ['인터넷이 없으면', '마지막에 받은 기록을 봐요']]) + '</div><div class="card"><h2>아이폰</h2>' + gFacts([['새 기록', '저절로 받아요'], ['새 기능', '앱을 한두 번 다시 열면 바뀌어요'], ['인터넷이 없으면', '마지막에 받은 기록을 봐요']]) + '</div>' +
      '<p class="gnote">덮어 설치할 때 예전 앱을 지우지 마세요. 앱을 지우면 초등 기록도 사라져요.</p>';
  }],
  ['달력 연결', '메신져 달력의 대회가 저절로 들어와요', function () {
    return '<div class="card">' + gSteps([['달력에 넣기', '메신져 달력에서 ‘일정’으로 대회를 넣어요'], ['농구 앱 열기', '대회가 목록에 저절로 생겨요'], ['경기 적기', '경기 기록하기에서 그 대회를 골라요']]) + '</div>' +
      '<div class="card"><h2 style="color:#15803D">들어오는 일정</h2><p>아빠가 ‘일정’으로 넣었고, 제목에 ‘대회’나 ‘농구’가 있는 것</p></div><div class="card"><h2 style="color:var(--acc)">들어오지 않는 일정</h2><p>생일과 기념일, 다른 가족이 넣은 일정, 연습·친선 경기, 앱에서 이미 지운 대회</p></div>' +
      '<a class="btn line" href="#/set">' + (calKey() ? '달력 연결 확인하기' : '달력 연결하러 가기') + '</a>';
  }, 'fam'],
  ['안전', '암호가 없으면 선수 기록을 볼 수 없어요', function () {
    return '<div class="card">' + gRow('globe', 'k', '누구나 볼 수 있는 것', '기록이 보이지 않는 빈 앱') + '</div><div class="card">' + gRow('lock', 'o', '암호가 있어야 보는 것', (family() ? '중학교 기록과 달력의 대회. 두 암호는 서로 달라요' : '자동 수집한 경기 기록')) + '</div><div class="card">' + gRow('phone', 'b', '내 휴대폰에만 있는 것', '아이의 초등 기록과 사진') + '</div>' +
      '<div class="card"><h2>어떻게 잠그나요?</h2><p>은행 등에서도 널리 쓰는 AES-256 방식으로 잠가요. 매일 일하는 로봇도 암호가 필요해서, GitHub의 비밀 보관함에 따로 넣어 두었어요.</p></div><p class="gnote">암호를 아는 사람은 누구나 볼 수 있으니 다른 사람에게 알려 주지 마세요.</p>';
  }],
  ['도움말', '궁금한 것을 눌러 보세요', function () {
    return gAsk('새 중학교 기록이 안 보여요', '인터넷을 확인하고 앱을 껐다 켜세요. 기록지가 아직 올라오지 않았을 수도 있어요.') + gAsk('클럽 팀 이름 뒤에 U11 같은 글자가 있어요', '유소년 대회는 남녀가 아니라 나이(U10, U11 등)로 나눠 겨뤄요. 나이별 경기는 남초 클럽에 넣고, 같은 클럽의 다른 나이 팀과 섞이지 않게 팀 이름 뒤에 나이를 붙였어요. 여초 클럽에는 여자 부문 경기만 들어가요.') + gAsk('지난해 기록은 어디서 봐요?', '자동 수집 기록은 학년도로 나눠요. 학년도는 3월 1일에 시작해서, 1~2월 대회는 지난 학년도에 들어가요. 화면 위의 ‘2026년도’ 같은 버튼으로 해마다 따로 볼 수 있어요.') + gAsk('암호를 다시 물어봐요', '중등 화면 암호를 다시 넣으세요. 앱을 새로 설치하거나 휴대폰을 바꾸면 다시 물어봐요.') +
      gAsk('달력의 대회가 안 들어와요', '제목에 ‘대회’나 ‘농구’가 있는지 확인하고, 설정에서 ‘지금 불러오기’를 누르세요.') + gAsk('휴대폰을 바꿔요', '예전 휴대폰의 설정에서 ‘백업 파일 만들기’를 누르고, 새 휴대폰에서 ‘백업 파일 불러오기’를 누르세요.') +
      gAsk('다른 휴대폰에서도 초등 기록을 보고 싶어요', '저절로 맞춰지지는 않아요. 백업 파일을 보내고, 받은 휴대폰에서 불러온 뒤 ‘합치기’를 고르세요.') + gAsk('연습 경기는 어디에 적나요?', '경기 기록하기에서 ‘대회 없음 (연습·친선 경기)’을 고르세요.');
  }]
];
function guidePages() { return GUIDE_ALL.filter(function (g) { return g[3] !== 'fam' || family(); }); } // 달력 쪽은 가족 기기만
function vGuide() {
  var GUIDE = guidePages(), i = Math.min(GUIDE.length, Math.max(1, parseInt(cur.id, 10) || 1)) - 1, g = GUIDE[i], last = i === GUIDE.length - 1;
  return topBar('앱 설명서', '<span class="sub" style="padding:0 8px">' + (i + 1) + ' / ' + GUIDE.length + '</span>') + '<div class="gdots" role="group" aria-label="설명서 차례">' + GUIDE.map(function (x, n) {
    return '<button data-act="guide" data-v="' + (n + 1) + '" aria-label="' + (n + 1) + '. ' + x[0] + '"' + (n === i ? ' aria-current="page"' : '') + '><i' + (n <= i ? ' class="on"' : '') + '></i></button>';
  }).join('') + '</div><div class="body guide"><div><div class="sub">' + g[0] + '</div><h1 class="h">' + g[1] + '</h1></div>' + g[2]() + '</div>' +
    '<div class="gnav"><div>' + (i ? '<button class="btn line" data-act="guide" data-v="' + i + '">이전</button>' : '') + (last ? '<button class="btn" data-act="back">닫기</button>' : '<button class="btn" data-act="guide" data-v="' + (i + 2) + '">다음 · ' + GUIDE[i + 1][0] + '</button>') + '</div></div>';
}
ACT.guide = function (v) { go('#/guide/' + v, true); }; // 쪽을 넘겨도 뒤로 가기 한 번이면 설명서를 나간다
