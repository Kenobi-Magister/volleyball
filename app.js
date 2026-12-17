(function () {
  "use strict";

  const { HERO_PHOTO, THEORY_SECTIONS, COURT_ZONES, QUESTIONS } = window.VOLLEYBALL_DATA;
  const LETTERS = ["А", "Б", "В", "Г"];
  const STORAGE_KEY = "volleyball_site_state_v3";

  const TOPIC_ORDER = [
    { id: "serve", label: "Подача и приём" },
    { id: "positions", label: "Позиции и переходы" },
    { id: "roles", label: "Амплуа и либеро" },
    { id: "gameplay", label: "Розыгрыш и сетка" },
    { id: "refereeing", label: "Судейство и санкции" }
  ];

  function loadState() {
    const defaults = {
      activeView: "theory",
      currentIndex: 0,
      answers: {}, // { [questionId]: optionIndex }
      flagged: [], // [questionId]
      finished: false,
      elapsedSeconds: 0,
      matrixFilter: "all",
      selectedZone: 4
    };

    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaults;
      const parsed = JSON.parse(raw);
      return {
        ...defaults,
        ...parsed,
        answers: parsed.answers && typeof parsed.answers === "object" ? parsed.answers : {},
        flagged: Array.isArray(parsed.flagged) ? parsed.flagged : []
      };
    } catch {
      return defaults;
    }
  }

  let state = loadState();
  let timerId = null;

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Игнорируем ошибку квоты хранилища
    }
  }

  // ================= DOM-элементы =================
  const navTabs = document.querySelectorAll(".nav-tab");
  const viewSections = {
    theory: document.getElementById("view-theory"),
    quiz: document.getElementById("view-quiz"),
    matrix: document.getElementById("view-matrix")
  };

  const headerAnsweredCount = document.getElementById("headerAnsweredCount");
  const heroPhotoWrap = document.getElementById("heroPhotoWrap");
  const heroPhotoImg = document.getElementById("heroPhotoImg");
  const heroPhotoCaption = document.getElementById("heroPhotoCaption");
  const theoryTocList = document.getElementById("theoryTocList");
  const theorySectionsContainer = document.getElementById("theorySectionsContainer");

  const timerDisplay = document.getElementById("timerDisplay");
  const resetQuizBtn = document.getElementById("resetQuizBtn");
  const finishQuizBtn = document.getElementById("finishQuizBtn");
  const quizResultBanner = document.getElementById("quizResultBanner");

  const questionTopicLabel = document.getElementById("questionTopicLabel");
  const questionCounter = document.getElementById("questionCounter");
  const flagQuestionBtn = document.getElementById("flagQuestionBtn");
  const quizProgressBar = document.getElementById("quizProgressBar");
  const questionTitle = document.getElementById("questionTitle");
  const optionsList = document.getElementById("optionsList");
  const prevQuestionBtn = document.getElementById("prevQuestionBtn");
  const clearAnswerBtn = document.getElementById("clearAnswerBtn");
  const nextQuestionBtn = document.getElementById("nextQuestionBtn");

  const sidebarMatrixGrid = document.getElementById("sidebarMatrixGrid");
  const matrixMiniStat = document.getElementById("matrixMiniStat");

  const printMatrixBtn = document.getElementById("printMatrixBtn");
  const backToQuizBtn = document.getElementById("backToQuizBtn");
  const analyticsGrid = document.getElementById("analyticsGrid");
  const compactMatrixGrid = document.getElementById("compactMatrixGrid");
  const matrixTableBody = document.getElementById("matrixTableBody");
  const filterChips = document.querySelectorAll(".filter-chip");

  // ================= Вспомогательные функции =================
  function createEl(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined) el.textContent = text;
    return el;
  }

  function formatTime(sec) {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }

  function getAnsweredCount() {
    return Object.keys(state.answers).length;
  }

  function getScore() {
    let correct = 0;
    let answered = 0;
    for (const q of QUESTIONS) {
      const chosen = state.answers[q.id];
      if (chosen !== undefined) {
        answered += 1;
        if (chosen === q.correctIndex) correct += 1;
      }
    }
    return { correct, answered, total: QUESTIONS.length };
  }

  // ================= Переключение вкладок =================
  function switchView(viewName) {
    state.activeView = viewName;
    saveState();

    navTabs.forEach((btn) => {
      const isTarget = btn.dataset.view === viewName;
      btn.classList.toggle("is-active", isTarget);
      btn.setAttribute("aria-selected", String(isTarget));
    });

    Object.entries(viewSections).forEach(([key, sec]) => {
      const show = key === viewName;
      sec.hidden = !show;
      sec.classList.toggle("is-active", show);
    });

    if (viewName === "quiz") {
      renderQuiz();
      startTimerIfNeeded();
    } else {
      stopTimer();
    }

    if (viewName === "matrix") {
      renderFullMatrix();
    }
  }

  // ================= Таймер =================
  function startTimerIfNeeded() {
    stopTimer();
    if (state.activeView === "quiz" && !state.finished) {
      timerId = window.setInterval(() => {
        state.elapsedSeconds += 1;
        timerDisplay.textContent = formatTime(state.elapsedSeconds);
        if (state.elapsedSeconds % 5 === 0) saveState();
      }, 1000);
    }
  }

  function stopTimer() {
    if (timerId !== null) {
      clearInterval(timerId);
      timerId = null;
    }
  }

  // ================= Рендер теории, фото и интерактивной площадки =================
  function renderHeroPhoto() {
    if (!HERO_PHOTO || !heroPhotoImg) return;
    heroPhotoImg.src = HERO_PHOTO.url;
    heroPhotoImg.alt = HERO_PHOTO.alt;
    heroPhotoCaption.textContent = HERO_PHOTO.caption;
    heroPhotoImg.onerror = () => {
      heroPhotoWrap.hidden = true;
    };
  }

  function renderTheory() {
    renderHeroPhoto();
    theoryTocList.innerHTML = "";
    theorySectionsContainer.innerHTML = "";

    THEORY_SECTIONS.forEach((sec) => {
      const li = createEl("li");
      const a = createEl("a", "", `${sec.badge}: ${sec.title}`);
      a.href = `#section-${sec.id}`;
      li.appendChild(a);
      theoryTocList.appendChild(li);

      const card = createEl("article", "theory-section-card");
      card.id = `section-${sec.id}`;

      card.appendChild(createEl("span", "theory-section-badge", sec.badge));
      card.appendChild(createEl("h2", "", sec.title));
      card.appendChild(createEl("p", "theory-lead", sec.lead));

      if (sec.photo && sec.photo.url) {
        const figure = createEl("figure", "theory-photo");
        const img = document.createElement("img");
        img.src = sec.photo.url;
        img.alt = sec.photo.alt || sec.title;
        img.loading = "lazy";
        if (sec.photo.position) {
          img.style.objectPosition = sec.photo.position;
        }
        img.onerror = () => {
          figure.hidden = true;
        };
        figure.appendChild(img);
        if (sec.photo.caption) {
          figure.appendChild(createEl("figcaption", "", sec.photo.caption));
        }
        card.appendChild(figure);
      }

      sec.blocks.forEach((block) => {
        const blockEl = createEl("div", "theory-block");
        blockEl.appendChild(createEl("h3", "", block.heading));

        block.paragraphs.forEach((pText) => {
          blockEl.appendChild(createEl("p", "", pText));
        });

        if (block.facts && block.facts.length > 0) {
          const factsGrid = createEl("div", "facts-grid");
          block.facts.forEach((fact) => {
            const chip = createEl("div", "fact-chip");
            chip.appendChild(createEl("span", "", fact.label));
            chip.appendChild(createEl("strong", "", fact.value));
            factsGrid.appendChild(chip);
          });
          blockEl.appendChild(factsGrid);
        }

        card.appendChild(blockEl);
      });

      if (sec.hasCourtDiagram) {
        card.appendChild(buildCourtWidget());
      }

      theorySectionsContainer.appendChild(card);
    });
  }

  function buildCourtWidget() {
    const widget = createEl("div", "court-widget");

    const svgWrap = createEl("div", "court-svg-wrap");
    svgWrap.innerHTML = `
      <svg class="court-svg" viewBox="0 0 420 400" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Схема зон волейбольной площадки 1–6">
        <rect x="0" y="0" width="420" height="400" rx="12" fill="#0284C7" />
        <text x="210" y="24" text-anchor="middle" fill="#E0F2FE" font-size="12" font-weight="700">СЕТКА (высота: 2,43 м муж. / 2,24 м жен.)</text>
        <line x1="40" y1="42" x2="380" y2="42" stroke="#FFFFFF" stroke-width="6" stroke-dasharray="10 6" />
        <rect x="46" y="30" width="6" height="22" rx="2" fill="#EF4444" stroke="#FFFFFF" stroke-width="1"/>
        <rect x="368" y="30" width="6" height="22" rx="2" fill="#EF4444" stroke="#FFFFFF" stroke-width="1"/>
        <rect x="50" y="46" width="320" height="300" fill="#F97316" stroke="#FFFFFF" stroke-width="3" />
        <g class="zone-group" data-zone="4">
          <rect class="zone-rect" x="50" y="46" width="106.6" height="100" fill="#FB923C" stroke="#FFFFFF" stroke-width="1.5" />
          <text x="103" y="96" text-anchor="middle" fill="#0F172A" font-size="24" font-weight="800">4</text>
          <text x="103" y="118" text-anchor="middle" fill="#1E293B" font-size="11" font-weight="600">Доигровщик</text>
        </g>
        <g class="zone-group" data-zone="3">
          <rect class="zone-rect" x="156.6" y="46" width="106.7" height="100" fill="#FDBA74" stroke="#FFFFFF" stroke-width="1.5" />
          <text x="210" y="96" text-anchor="middle" fill="#0F172A" font-size="24" font-weight="800">3</text>
          <text x="210" y="118" text-anchor="middle" fill="#1E293B" font-size="11" font-weight="600">Центр. блок</text>
        </g>
        <g class="zone-group" data-zone="2">
          <rect class="zone-rect" x="263.3" y="46" width="106.7" height="100" fill="#FB923C" stroke="#FFFFFF" stroke-width="1.5" />
          <text x="316" y="96" text-anchor="middle" fill="#0F172A" font-size="24" font-weight="800">2</text>
          <text x="316" y="118" text-anchor="middle" fill="#1E293B" font-size="11" font-weight="600">Связующий</text>
        </g>
        <g class="zone-group" data-zone="5">
          <rect class="zone-rect" x="50" y="146" width="106.6" height="200" fill="#EA580C" stroke="#FFFFFF" stroke-width="1.5" />
          <text x="103" y="246" text-anchor="middle" fill="#FFFFFF" font-size="26" font-weight="800">5</text>
          <text x="103" y="268" text-anchor="middle" fill="#FFEDD5" font-size="11" font-weight="600">Защита / Либеро</text>
        </g>
        <g class="zone-group" data-zone="6">
          <rect class="zone-rect" x="156.6" y="146" width="106.7" height="200" fill="#F97316" stroke="#FFFFFF" stroke-width="1.5" />
          <text x="210" y="246" text-anchor="middle" fill="#FFFFFF" font-size="26" font-weight="800">6</text>
          <text x="210" y="268" text-anchor="middle" fill="#FFEDD5" font-size="11" font-weight="600">Защита / Пайп</text>
        </g>
        <g class="zone-group" data-zone="1">
          <rect class="zone-rect" x="263.3" y="146" width="106.7" height="200" fill="#EA580C" stroke="#FFFFFF" stroke-width="1.5" />
          <text x="316" y="246" text-anchor="middle" fill="#FFFFFF" font-size="26" font-weight="800">1</text>
          <text x="316" y="268" text-anchor="middle" fill="#FFEDD5" font-size="11" font-weight="600">Подача / Диаг.</text>
        </g>
        <line x1="40" y1="146" x2="380" y2="146" stroke="#FFFFFF" stroke-width="3.5" />
        <rect x="132" y="135" width="156" height="20" rx="6" fill="#0F172A" opacity="0.82"/>
        <text x="210" y="149" text-anchor="middle" fill="#FFFFFF" font-size="11" font-weight="700">Линия атаки (3 м от сетки)</text>
        <text x="210" y="366" text-anchor="middle" fill="#E0F2FE" font-size="11.5" font-weight="700">Лицевая линия • Ширина площадки 9 м • Зона подачи (за 1-й зоной)</text>
        <text x="210" y="384" text-anchor="middle" fill="#BAE6FD" font-size="11">Нажмите на любую зону (1–6), чтобы увидеть её описание</text>
      </svg>
    `;

    const infoBox = createEl("div", "zone-info-box");
    const zoneTag = createEl("span", "zone-info-tag");
    const zoneTitle = createEl("h4");
    const zoneDesc = createEl("p");
    const pillsRow = createEl("div", "zone-pills");

    function updateZoneUI(zoneNumber) {
      state.selectedZone = zoneNumber;
      const data = COURT_ZONES.find((z) => z.zone === zoneNumber) || COURT_ZONES[0];
      zoneTag.textContent = data.row;
      zoneTitle.textContent = data.title;
      zoneDesc.textContent = data.desc;

      svgWrap.querySelectorAll(".zone-group").forEach((g) => {
        g.classList.toggle("is-selected", Number(g.dataset.zone) === zoneNumber);
      });
      pillsRow.querySelectorAll(".zone-pill-btn").forEach((b) => {
        b.classList.toggle("is-selected", Number(b.dataset.zone) === zoneNumber);
      });
    }

    [4, 3, 2, 5, 6, 1].forEach((num) => {
      const pill = createEl("button", "zone-pill-btn", `Зона ${num}`);
      pill.type = "button";
      pill.dataset.zone = String(num);
      pill.addEventListener("click", () => {
        updateZoneUI(num);
        saveState();
      });
      pillsRow.appendChild(pill);
    });

    svgWrap.querySelectorAll(".zone-group").forEach((g) => {
      g.addEventListener("click", () => {
        updateZoneUI(Number(g.dataset.zone));
        saveState();
      });
    });

    infoBox.appendChild(zoneTag);
    infoBox.appendChild(zoneTitle);
    infoBox.appendChild(zoneDesc);
    infoBox.appendChild(pillsRow);

    widget.appendChild(svgWrap);
    widget.appendChild(infoBox);

    updateZoneUI(state.selectedZone || 4);
    return widget;
  }

  // ================= Рендер теста (без вывода правильных ответов) =================
  function renderHeaderProgress() {
    headerAnsweredCount.textContent = String(getAnsweredCount());
  }

  function renderQuiz() {
    renderHeaderProgress();
    timerDisplay.textContent = formatTime(state.elapsedSeconds);

    finishQuizBtn.disabled = state.finished;
    finishQuizBtn.textContent = state.finished ? "Тест завершён" : "Завершить тест";

    renderResultBanner();
    renderCurrentQuestion();
    renderSidebarMatrix();
  }

  function renderResultBanner() {
    if (!state.finished) {
      quizResultBanner.hidden = true;
      quizResultBanner.innerHTML = "";
      return;
    }

    const { correct, answered, total } = getScore();
    const pct = Math.round((correct / total) * 100);
    let gradeClass = "grade-low";
    if (pct >= 85) {
      gradeClass = "grade-great";
    } else if (pct >= 60) {
      gradeClass = "grade-mid";
    }

    quizResultBanner.className = `result-banner ${gradeClass}`;
    quizResultBanner.hidden = false;
    quizResultBanner.innerHTML = "";

    const left = createEl("div");
    left.appendChild(createEl("h3", "", `Тест завершён • Итог: ${correct} из ${total} (${pct}%)`));
    left.appendChild(
      createEl(
        "p",
        "",
        `Отвечено вопросов: ${answered} из ${total}. Время: ${formatTime(state.elapsedSeconds)}. Правильные ответы по отдельным вопросам не раскрываются.`
      )
    );

    const right = createEl("div");
    const openMatrixBtn = createEl("button", "btn btn-primary btn-sm", "Смотреть матрицу ответов");
    openMatrixBtn.type = "button";
    openMatrixBtn.addEventListener("click", () => switchView("matrix"));
    right.appendChild(openMatrixBtn);

    quizResultBanner.appendChild(left);
    quizResultBanner.appendChild(right);
  }

  function renderCurrentQuestion() {
    const q = QUESTIONS[state.currentIndex];
    const chosen = state.answers[q.id];
    const isFlagged = state.flagged.includes(q.id);

    questionTopicLabel.textContent = q.topicLabel;
    questionCounter.textContent = `Вопрос ${state.currentIndex + 1} из ${QUESTIONS.length}`;
    flagQuestionBtn.classList.toggle("is-flagged", isFlagged);
    flagQuestionBtn.textContent = isFlagged ? "⚑ Помечен" : "⚑ Пометить";

    const pct = ((state.currentIndex + 1) / QUESTIONS.length) * 100;
    quizProgressBar.style.width = `${pct}%`;

    questionTitle.textContent = `${q.id}. ${q.question}`;
    optionsList.innerHTML = "";

    q.options.forEach((optText, idx) => {
      const btn = createEl("button", "option-btn");
      btn.type = "button";
      btn.setAttribute("role", "radio");
      btn.setAttribute("aria-checked", String(chosen === idx));

      if (chosen === idx) btn.classList.add("is-selected");
      if (state.finished) btn.disabled = true;

      const letterSpan = createEl("span", "option-letter", LETTERS[idx]);
      const textSpan = createEl("span", "option-text", optText);
      btn.appendChild(letterSpan);
      btn.appendChild(textSpan);

      btn.addEventListener("click", () => selectOption(q.id, idx));
      optionsList.appendChild(btn);
    });

    prevQuestionBtn.disabled = state.currentIndex === 0;
    nextQuestionBtn.disabled = state.currentIndex === QUESTIONS.length - 1;
    clearAnswerBtn.disabled = state.finished || chosen === undefined;
  }

  function renderSidebarMatrix() {
    sidebarMatrixGrid.innerHTML = "";
    matrixMiniStat.textContent = `${getAnsweredCount()} / ${QUESTIONS.length}`;

    QUESTIONS.forEach((q, idx) => {
      const chosen = state.answers[q.id];
      const isFlagged = state.flagged.includes(q.id);

      const cell = createEl("button", "mini-cell");
      cell.type = "button";
      cell.title = `Вопрос ${q.id}: ${q.topicLabel}`;

      if (idx === state.currentIndex) cell.classList.add("is-current");
      if (isFlagged) cell.classList.add("is-flagged");
      if (chosen !== undefined) cell.classList.add("is-answered");

      cell.appendChild(createEl("span", "", String(q.id)));
      if (chosen !== undefined) {
        cell.appendChild(createEl("span", "mini-cell-letter", LETTERS[chosen]));
      }

      cell.addEventListener("click", () => {
        state.currentIndex = idx;
        saveState();
        renderQuiz();
      });

      sidebarMatrixGrid.appendChild(cell);
    });
  }

  function selectOption(questionId, optionIndex) {
    if (state.finished) return;
    state.answers[questionId] = optionIndex;
    saveState();
    renderQuiz();
  }

  function finishQuiz() {
    const unanswered = QUESTIONS.length - getAnsweredCount();
    if (unanswered > 0) {
      const ok = window.confirm(
        `У вас осталось ${unanswered} неотвеченных вопросов. Завершить тест и зафиксировать ответы?`
      );
      if (!ok) return;
    }
    state.finished = true;
    stopTimer();
    saveState();
    renderQuiz();
  }

  function resetQuiz() {
    const ok = window.confirm("Сбросить все ответы, пометки и обнулить таймер?");
    if (!ok) return;
    state.answers = {};
    state.flagged = [];
    state.finished = false;
    state.currentIndex = 0;
    state.elapsedSeconds = 0;
    saveState();
    renderQuiz();
    if (state.activeView === "matrix") renderFullMatrix();
    startTimerIfNeeded();
  }

  // ================= Рендер полной Матрицы ответов (без ключей и правильных ответов) =================
  function renderFullMatrix() {
    renderHeaderProgress();

    const { correct, answered, total } = getScore();

    filterChips.forEach((chip) => {
      chip.classList.toggle("is-active", chip.dataset.filter === state.matrixFilter);
    });

    analyticsGrid.innerHTML = "";

    const overallCard = createEl("div", "analytics-card");
    overallCard.appendChild(
      createEl("div", "label", state.finished ? "Итоговый балл (без ключей)" : "Прогресс заполнения")
    );
    const mainVal = state.finished
      ? `${correct} / ${total} (${Math.round((correct / total) * 100)}%)`
      : `${answered} / ${total}`;
    overallCard.appendChild(createEl("div", "value", mainVal));
    const overallBar = createEl("div", "analytics-bar");
    const overallFill = createEl("span");
    overallFill.style.width = `${Math.round(((state.finished ? correct : answered) / total) * 100)}%`;
    overallBar.appendChild(overallFill);
    overallCard.appendChild(overallBar);
    analyticsGrid.appendChild(overallCard);

    TOPIC_ORDER.forEach((topic) => {
      const qs = QUESTIONS.filter((q) => q.topic === topic.id);
      const tAnswered = qs.filter((q) => state.answers[q.id] !== undefined).length;

      const card = createEl("div", "analytics-card");
      card.appendChild(createEl("div", "label", topic.label));
      card.appendChild(createEl("div", "value", `${tAnswered} / ${qs.length} отв.`));
      const bar = createEl("div", "analytics-bar");
      const fill = createEl("span");
      fill.style.width = `${Math.round((tAnswered / qs.length) * 100)}%`;
      bar.appendChild(fill);
      card.appendChild(bar);
      analyticsGrid.appendChild(card);
    });

    const filteredQuestions = QUESTIONS.filter((q) => {
      const chosen = state.answers[q.id];
      const isFlagged = state.flagged.includes(q.id);
      if (state.matrixFilter === "answered") return chosen !== undefined;
      if (state.matrixFilter === "unanswered") return chosen === undefined;
      if (state.matrixFilter === "flagged") return isFlagged;
      return true;
    });

    compactMatrixGrid.innerHTML = "";
    if (filteredQuestions.length === 0) {
      compactMatrixGrid.appendChild(
        createEl("p", "muted", "Нет вопросов, соответствующих выбранному фильтру.")
      );
    } else {
      filteredQuestions.forEach((q) => {
        const chosen = state.answers[q.id];
        const isFlagged = state.flagged.includes(q.id);

        const cell = createEl("button", "matrix-cell-card");
        cell.type = "button";
        if (chosen !== undefined) cell.classList.add("is-answered");

        const top = createEl("div", "matrix-cell-top");
        top.appendChild(createEl("span", "", `№ ${q.id}`));
        if (isFlagged) top.appendChild(createEl("span", "", "⚑"));
        cell.appendChild(top);

        const ansRow = createEl("div", "matrix-cell-answers");
        const userBadge = createEl(
          "span",
          "answer-badge",
          chosen !== undefined ? LETTERS[chosen] : "—"
        );
        userBadge.title = "Ваш выбранный вариант";
        ansRow.appendChild(userBadge);
        ansRow.appendChild(
          createEl("span", "muted", chosen !== undefined ? "Выбран" : "Пропуск")
        );
        cell.appendChild(ansRow);

        cell.appendChild(createEl("div", "matrix-cell-topic", q.topicLabel));

        cell.addEventListener("click", () => {
          state.currentIndex = q.id - 1;
          saveState();
          switchView("quiz");
        });

        compactMatrixGrid.appendChild(cell);
      });
    }

    matrixTableBody.innerHTML = "";
    filteredQuestions.forEach((q) => {
      const chosen = state.answers[q.id];
      const tr = createEl("tr");

      tr.appendChild(createEl("td", "", String(q.id)));
      tr.appendChild(createEl("td", "", q.topicLabel));

      const qTd = createEl("td");
      qTd.appendChild(createEl("strong", "", q.question));
      tr.appendChild(qTd);

      const userAnsText =
        chosen !== undefined ? `${LETTERS[chosen]} — ${q.options[chosen]}` : "Нет ответа";
      tr.appendChild(createEl("td", "", userAnsText));

      const statusTd = createEl("td");
      const tag = createEl("span", "status-tag");
      if (chosen !== undefined) {
        tag.classList.add("st-answered");
        tag.textContent = state.finished ? "Зафиксирован" : "Выбран";
      } else {
        tag.classList.add("st-empty");
        tag.textContent = "Не отвечен";
      }
      statusTd.appendChild(tag);
      tr.appendChild(statusTd);

      const actionTd = createEl("td");
      const goBtn = createEl("button", "btn btn-secondary btn-sm", "К вопросу");
      goBtn.type = "button";
      goBtn.addEventListener("click", () => {
        state.currentIndex = q.id - 1;
        saveState();
        switchView("quiz");
      });
      actionTd.appendChild(goBtn);
      tr.appendChild(actionTd);

      matrixTableBody.appendChild(tr);
    });
  }

  // ================= Обработчики событий =================
  navTabs.forEach((tab) => {
    tab.addEventListener("click", () => switchView(tab.dataset.view));
  });

  document.getElementById("startQuizFromTheoryBtn").addEventListener("click", () => switchView("quiz"));
  document.getElementById("openMatrixFromTheoryBtn").addEventListener("click", () => switchView("matrix"));
  document.getElementById("goToFullMatrixBtn").addEventListener("click", () => switchView("matrix"));
  backToQuizBtn.addEventListener("click", () => switchView("quiz"));

  flagQuestionBtn.addEventListener("click", () => {
    const q = QUESTIONS[state.currentIndex];
    const idx = state.flagged.indexOf(q.id);
    if (idx === -1) {
      state.flagged.push(q.id);
    } else {
      state.flagged.splice(idx, 1);
    }
    saveState();
    renderQuiz();
  });

  prevQuestionBtn.addEventListener("click", () => {
    if (state.currentIndex > 0) {
      state.currentIndex -= 1;
      saveState();
      renderQuiz();
    }
  });

  nextQuestionBtn.addEventListener("click", () => {
    if (state.currentIndex < QUESTIONS.length - 1) {
      state.currentIndex += 1;
      saveState();
      renderQuiz();
    }
  });

  clearAnswerBtn.addEventListener("click", () => {
    if (state.finished) return;
    const q = QUESTIONS[state.currentIndex];
    delete state.answers[q.id];
    saveState();
    renderQuiz();
  });

  finishQuizBtn.addEventListener("click", finishQuiz);
  resetQuizBtn.addEventListener("click", resetQuiz);

  filterChips.forEach((chip) => {
    chip.addEventListener("click", () => {
      state.matrixFilter = chip.dataset.filter;
      saveState();
      renderFullMatrix();
    });
  });

  printMatrixBtn.addEventListener("click", () => window.print());

  document.addEventListener("keydown", (e) => {
    if (state.activeView !== "quiz") return;
    if (e.target && ["INPUT", "TEXTAREA"].includes(e.target.tagName)) return;

    if (e.key === "ArrowLeft" && state.currentIndex > 0) {
      state.currentIndex -= 1;
      saveState();
      renderQuiz();
    } else if (e.key === "ArrowRight" && state.currentIndex < QUESTIONS.length - 1) {
      state.currentIndex += 1;
      saveState();
      renderQuiz();
    } else if (["1", "2", "3", "4"].includes(e.key) && !state.finished) {
      const q = QUESTIONS[state.currentIndex];
      selectOption(q.id, Number(e.key) - 1);
    }
  });

  renderTheory();
  renderHeaderProgress();
  switchView(state.activeView || "theory");
})();
