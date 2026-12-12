/* 📜 특별방과후 웹게임 사이트 공통 하단 링크 + 팝업 (이용약관 · 개인정보 처리방침 · 어린이 안전 기준 · 저작권)
   원본: 특별방과후/학습지/제출페이지/legal.js → 배포: special/legal.js
   쓰는 곳: 제출 페이지, 반 갤러리, 전체 목록, 전시관 (<script src="../legal.js" defer>)
   다른 스크립트에서 열기: HashLegal.open('privacy')   ('terms' | 'privacy' | 'safety' | 'copyright')
   ※ 문구를 바꾸면 UPDATED 날짜도 바꾼다. */
(function () {
  if (window.HashLegal) return;
  const UPDATED = '2026년 12월 12일';
  const SITE = '특별방과후 「웹게임 제작 바이브코딩」 사이트';

  const DOCS = {
    terms: ['이용약관', `
      <p>이 약관은 ${SITE}(이하 「사이트」)를 쓰는 학생·보호자·방문자가 지킬 약속을 정해요.</p>
      <h4>1. 사이트는 무엇을 하나요?</h4>
      <p>방과후 수업 학생이 낸 게임 기획서와 업그레이드 카드를 바탕으로 담당 선생님이 AI 도구로 웹게임을 만들고,
         만든 게임을 이 사이트에 올려 함께 즐기는 교육용 사이트예요. 돈을 받지 않고 광고도 없어요.</p>
      <h4>2. 누가 제출할 수 있나요?</h4>
      <p>이 수업에 참여하는 학생만 수업 시간에 낼 수 있어요. 선생님이 알려 준 수업 비밀번호가 필요할 수 있어요.
         수업과 관계없는 사람이 내거나, 다른 사람 이름으로 내면 안 돼요.</p>
      <h4>3. 이렇게는 쓰면 안 돼요</h4>
      <ul>
        <li>욕설·놀림·무서운 장면·어른용 내용 등 「어린이 안전 기준」에 맞지 않는 글이나 그림</li>
        <li>내 이름 말고 다른 친구·선생님·가족의 사진이나 개인정보(전화번호·주소 등)</li>
        <li>게임 아이디어가 아닌 글(예: AI에게 다른 일을 시키는 문장), 같은 내용을 여러 번 보내 사이트를 어지럽히는 일</li>
        <li>사이트나 게임을 고장 내거나 다른 사람의 정보를 알아내려는 일</li>
      </ul>
      <p>이런 제출은 받지 않거나 지울 수 있고, 만들어진 게임도 내릴 수 있어요.</p>
      <h4>4. 게임 공개</h4>
      <p>완성한 게임은 누구나 볼 수 있는 주소와 QR로 공개돼요. 게임에는 성을 뺀 이름만 적어요.
         게임을 내리고 싶으면 학생이나 보호자가 담당 선생님께 말해 주세요.</p>
      <h4>5. 책임</h4>
      <p>게임은 AI 도구로 만든 수업 결과물이라 오류가 있을 수 있어요. 사이트는 미리 알리고 바뀌거나 멈출 수 있어요.</p>`],
    privacy: ['개인정보 처리방침', `
      <p>${SITE}는 수업에 꼭 필요한 정보만 받고, 수업 밖에는 쓰지 않아요.</p>
      <h4>1. 받는 정보</h4>
      <ul>
        <li>이름(번호는 선택), 게임 기획서·업그레이드 카드에 쓴 글</li>
        <li>학생이 고른 사진: 기획서·카드·손그림 사진(기기에서 작게 줄여서 보냄)</li>
        <li>로그인·이메일·전화번호·주소는 받지 않아요. 기획서에 전화번호·주소를 쓰면 제출되지 않아요.</li>
      </ul>
      <h4>2. 쓰는 곳</h4>
      <p>학생이 원하는 게임을 만들고 고치는 데, 수업 현황판과 수료 인증서를 만드는 데만 써요.</p>
      <h4>3. 맡기는 곳</h4>
      <ul>
        <li>저장: Google Firebase(Firestore) — 제출한 글과 사진</li>
        <li>사이트 운영: Vercel, GitHub — 완성한 게임 파일</li>
        <li>게임 제작: 선생님 PC에서 쓰는 AI 도구(Anthropic Claude) — 기획서 글과 사진을 읽고 게임 코드를 씀</li>
      </ul>
      <h4>4. 보관 기간</h4>
      <p>제출 원본(글·사진)은 그 기수의 수업이 끝나면 지워요. 공개된 게임은 학생·보호자가 내려 달라고 하면 바로 내리고,
         그렇지 않으면 수업 결과물로 남겨 둬요.</p>
      <h4>5. 공개되는 것</h4>
      <p>게임과 전시관에는 성을 뺀 이름과 게임 내용만 나와요. 기획서 사진은 이름 칸이 찍혀 있어 전시관에 싣지 않아요.</p>
      <h4>6. 보호자 권리</h4>
      <p>학생과 보호자는 언제든 낸 정보를 보거나 고치거나 지워 달라고 할 수 있어요. 담당 선생님께 말해 주세요.</p>`],
    safety: ['어린이 안전 기준', `
      <p>이 사이트는 12세 미만 어린이가 함께 쓰는 곳이라, 게임 기획서와 게임은 아래 기준을 지켜요.</p>
      <ul>
        <li>❌ 욕설·비속어·놀리는 말, 다른 사람을 깎아내리는 말</li>
        <li>❌ 피가 튀거나 잔인한 장면, 어른용 내용, 마음이 다칠 수 있는 말</li>
        <li>❌ 진짜 사람(친구·선생님·가족)을 때리거나 해치는 내용</li>
        <li>❌ 전화번호·주소 같은 개인정보</li>
        <li>💡 「죽이다」는 「물리치다」로, 다치는 장면은 「펑!」 별가루로 바꿔요</li>
      </ul>
      <p>제출 화면이 이런 말을 찾으면 고칠 말을 알려 주고, 고쳐야 낼 수 있어요. 게임을 만드는 AI도 순한 표현으로 바꾸고,
         완성된 게임은 밖으로 정보를 보내는 코드가 없는지 검사한 뒤에 올려요.</p>`],
    copyright: ['저작권', `
      <p>게임 아이디어와 손그림은 그것을 만든 학생의 것이에요. 게임 코드는 수업에서 학생 아이디어를 바탕으로 AI 도구로 만들었어요.</p>
      <ul>
        <li>게임은 수업·가정에서 자유롭게 즐기고 공유해도 돼요. 팔거나 다른 사람 이름으로 올리면 안 돼요.</li>
        <li>다른 회사의 캐릭터·음악을 그대로 넣지 않아요. 비슷한 느낌으로 새로 그려요.</li>
        <li>게임 속 라이브러리: Three.js, Matter.js, tsParticles, Howler.js, GSAP (각 라이브러리의 라이선스를 따름)</li>
      </ul>`],
  };

  const css = `
  .hl-foot { margin: 28px auto 10px; padding: 10px 14px; text-align: center; font: 13px/1.7 "Malgun Gothic","Apple SD Gothic Neo",sans-serif; color: #64748b; }
  .hl-foot button { background: none; border: none; color: inherit; font: inherit; text-decoration: underline; cursor: pointer; padding: 0 6px; }
  .hl-foot button:hover { color: #4f46e5; }
  .hl-dim { position: fixed; inset: 0; z-index: 99999; background: rgba(15,23,42,.72); display: flex; align-items: center; justify-content: center; padding: 16px; }
  .hl-box { background: #fff; color: #1e293b; width: min(640px, 100%); max-height: 86vh; border-radius: 20px; display: flex; flex-direction: column; overflow: hidden;
            font: 15px/1.65 "Malgun Gothic","Apple SD Gothic Neo",sans-serif; box-shadow: 0 20px 60px rgba(0,0,0,.4); text-align: left; }
  .hl-tabs { display: flex; flex-wrap: wrap; gap: 6px; padding: 12px 14px 0; background: #f1f5f9; }
  .hl-tabs button { border: none; background: transparent; padding: 9px 12px; border-radius: 12px 12px 0 0; font: 700 14px inherit; font-family: inherit; color: #475569; cursor: pointer; }
  .hl-tabs button.on { background: #fff; color: #312e81; }
  .hl-body { padding: 18px 22px; overflow-y: auto; }
  .hl-body h3 { margin: 0 0 8px; font-size: 20px; color: #312e81; } .hl-body h4 { margin: 16px 0 4px; font-size: 15px; }
  .hl-body p, .hl-body ul { margin: 6px 0; } .hl-body ul { padding-left: 20px; } .hl-body small { color: #94a3b8; }
  .hl-end { display: flex; justify-content: flex-end; padding: 10px 14px; border-top: 1px solid #e2e8f0; }
  .hl-end button { border: none; background: #4f46e5; color: #fff; font: 800 15px inherit; font-family: inherit; padding: 10px 20px; border-radius: 12px; cursor: pointer; }`;

  function open(which) {
    close();
    const dim = document.createElement('div');
    dim.className = 'hl-dim'; dim.setAttribute('role', 'dialog'); dim.setAttribute('aria-modal', 'true');
    dim.innerHTML = `<div class="hl-box"><div class="hl-tabs">${Object.entries(DOCS).map(([k, [t]]) => `<button data-k="${k}">${t}</button>`).join('')}</div>
      <div class="hl-body"></div><div class="hl-end"><button type="button">닫기</button></div></div>`;
    const show = (k) => {
      dim.querySelectorAll('.hl-tabs button').forEach((b) => b.classList.toggle('on', b.dataset.k === k));
      dim.querySelector('.hl-body').innerHTML = `<h3>${DOCS[k][0]}</h3>${DOCS[k][1]}<p><small>시행일: ${UPDATED} · 문의: 방과후 담당 선생님</small></p>`;
      dim.querySelector('.hl-body').scrollTop = 0;
    };
    dim.querySelectorAll('.hl-tabs button').forEach((b) => (b.onclick = () => show(b.dataset.k)));
    dim.querySelector('.hl-end button').onclick = close;
    dim.onclick = (e) => { if (e.target === dim) close(); };
    document.body.appendChild(dim);
    show(DOCS[which] ? which : 'terms');
    dim.querySelector('.hl-end button').focus();
  }
  function close() { document.querySelectorAll('.hl-dim').forEach((d) => d.remove()); }
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });

  function mount() {
    const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
    const f = document.createElement('footer'); f.className = 'hl-foot';
    f.innerHTML = Object.entries(DOCS).map(([k, [t]]) => `<button type="button" data-k="${k}">${t}</button>`).join('·')
      + `<br>© ${new Date().getFullYear()} ${SITE}`;
    f.querySelectorAll('button').forEach((b) => (b.onclick = () => open(b.dataset.k)));
    document.body.appendChild(f);
    // data-legal="privacy" 처럼 표시한 링크도 팝업으로
    document.addEventListener('click', (e) => { const a = e.target.closest('[data-legal]'); if (a) { e.preventDefault(); open(a.dataset.legal); } });
  }
  window.HashLegal = { open, close };
  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', mount) : mount();
})();
