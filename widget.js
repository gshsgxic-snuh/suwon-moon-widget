(() => {
  "use strict";

  const widget = document.querySelector(".moon-widget");
  const scene = widget.querySelector(".sky-scene");
  const canvas = widget.querySelector("canvas");
  const range = widget.querySelector("input");
  const clock = widget.querySelector("output");
  const zoom = widget.querySelector(".sky-zoom-button");
  const phase = widget.querySelector(".sky-phase");
  const position = widget.querySelector(".sky-position");
  const riseSet = widget.querySelector(".sky-rise-set");
  const status = widget.querySelector(".sky-load-status");
  const compass = [...widget.querySelectorAll(".sky-compass span")];
  const degrees = 180 / Math.PI;
  const directions = ["북", "북동", "동", "남동", "남", "남서", "서", "북서"];
  const timeFormat = new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul", hourCycle: "h23", hour: "2-digit", minute: "2-digit"
  });
  const dayFormat = new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul", month: "numeric", day: "numeric"
  });
  let observation;
  let renderer;
  let calculationFailed = false;
  let surfaceFailed = false;
  let renderTimer = 0;
  let previewAnchor = null;

  function clamp(value, lower, upper) {
    return Math.max(lower, Math.min(upper, value));
  }

  function drawScenery() {
    const stars = scene.querySelector(".sky-stars");
    const town = scene.querySelector(".sky-town");
    let seed = 701;

    function sample() {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    }

    for (let index = 0; index < 108; index++) {
      const star = document.createElement("i");
      const size = 0.55 + sample() ** 4 * 1.38;
      star.style.left = (1 + 98 * sample()) + "%";
      star.style.top = (3 + 66 * sample()) + "%";
      star.style.opacity = String(0.17 + sample() * 0.70);
      star.style.setProperty("--size", size.toFixed(2) + "px");
      stars.appendChild(star);
    }

    for (let index = 0; index < 68; index++) {
      const building = document.createElement("i");
      const x = 16 + sample() * 68;
      const skyline = 82.5 + 2.7 * Math.sin(x * Math.PI / 100) + 3.3 * sample();
      building.style.left = x + "%";
      building.style.top = skyline + "%";
      building.style.setProperty("--block-width", (0.32 + sample() ** 2 * 1.24) + "%");
      building.style.setProperty("--block-height", (2.2 + sample() * 5) + "%");
      building.style.setProperty("--window-opacity", String(sample() ** 1.5 * 0.94));
      town.appendChild(building);
    }
  }

  function setCompass(azimuth) {
    const center = Math.round(azimuth / 45) % directions.length;
    const across = ((azimuth - center * 45 + 540) % 360 - 180) / 90;
    const width = scene.clientWidth;
    const inset = width > 28 ? 14 / width : 0;
    const x = 0.5 + across * (1 - 2 * inset);
    compass.forEach((label, index) => {
      label.textContent = directions[(center + index + 7) % directions.length];
    });
    scene.style.setProperty("--compass-x", (50 + across * 100) + "%");
    scene.style.setProperty("--sky-x", (clamp(x, 0.30, 0.70) * 100) + "%");
    return directions[center];
  }

  function formatEvent(when, viewingTime) {
    const eventDay = dayFormat.format(when);
    const viewingDay = dayFormat.format(viewingTime);
    const tomorrow = dayFormat.format(new Date(viewingTime.getTime() + 86400_000));
    const day = eventDay === viewingDay ? "" : eventDay === tomorrow ? "내일 " : eventDay + " ";
    return day + timeFormat.format(when);
  }

  function updateStatus() {
    if (calculationFailed) {
      status.hidden = false;
      status.textContent = "달 위치를 계산할 수 없어요";
      return;
    }
    const moonInView = observation?.aboveHorizon || scene.dataset.zoom === "true";
    status.hidden = observation !== undefined && (!moonInView || scene.dataset.render === "ready");
    status.textContent = surfaceFailed ? "달 표면을 불러올 수 없어요" : "달 표면 불러오는 중";
  }

  function drawMoon() {
    if (!renderer || !observation || document.hidden) return;
    if (!observation.aboveHorizon && scene.dataset.zoom !== "true") return;

    try {
      renderer.render({
        illuminatedFraction: observation.illuminatedFraction,
        brightLimbAngleDegrees: 90 + observation.brightLimbAngle * degrees,
        subObserverLongitudeDegrees: observation.subEarthLongitude,
        subObserverLatitudeDegrees: observation.subEarthLatitude,
        northAngleDegrees: observation.northAngle * degrees
      });
      scene.dataset.render = "ready";
      surfaceFailed = false;
      zoom.disabled = false;
    } catch (error) {
      console.error("달 표면을 그리지 못했습니다.", error);
      scene.dataset.render = "failed";
      surfaceFailed = true;
    }
    updateStatus();
  }

  function scheduleRender(delay = 95) {
    window.clearTimeout(renderTimer);
    renderTimer = window.setTimeout(drawMoon, delay);
  }

  function refresh() {
    const now = new Date();
    const minutes = Number(range.value);
    const time = minutes > 0 && previewAnchor
      ? new Date(previewAnchor.getTime() + minutes * 60_000)
      : now;

    try {
      observation = window.SuwonAstronomy.observe(time);
      calculationFailed = false;
    } catch (error) {
      console.error("달 위치를 계산하지 못했습니다.", error);
      calculationFailed = true;
      scene.dataset.visible = "false";
      position.textContent = "위치 계산 실패";
      range.disabled = true;
      zoom.disabled = true;
      updateStatus();
      return;
    }

    const { altitude, azimuth, sunAltitude, aboveHorizon, illuminatedFraction } = observation;
    const direction = setCompass(azimuth);
    const angle = Math.round(altitude);
    const offsetText = minutes === 0 ? "지금" : minutes + "분 후";
    clock.textContent = timeFormat.format(time);
    range.setAttribute("aria-valuetext", offsetText + ", " + clock.textContent + " 한국시간");
    range.disabled = false;
    zoom.disabled = !renderer;
    phase.textContent = observation.phaseName + " · 밝은 면 " + Math.round(illuminatedFraction * 100) + "%";
    position.textContent = aboveHorizon ? direction + "쪽 · " + Math.max(0, angle) + "°" : "지평선 아래";
    const nextEvent = aboveHorizon ? observation.nextSet : observation.nextRise;
    const eventName = aboveHorizon ? "월몰" : "월출";
    riseSet.textContent = nextEvent ? eventName + " " + formatEvent(nextEvent, time) : eventName + " 시각 없음";

    scene.dataset.visible = String(aboveHorizon);
    scene.style.setProperty("--sky-y", clamp(61 - altitude * 0.20, 46, 63) + "%");
    scene.style.setProperty("--dusk", String(clamp((sunAltitude + 20) / 15, 0.20, 1)));
    scene.style.setProperty("--daylight", String(clamp((sunAltitude + 3) / 10, 0, 1)));
    scene.style.setProperty("--stars", String(clamp((-sunAltitude - 2) / 17, 0, 1)));

    updateStatus();
    scheduleRender();
  }

  function setZoom(active) {
    scene.dataset.zoom = String(active);
    zoom.setAttribute("aria-pressed", String(active));
    zoom.textContent = active ? "하늘 보기" : "달 확대";
    updateStatus();
    scheduleRender(0);
  }

  function resetParallax() {
    scene.style.setProperty("--parallax-x", "0");
    scene.style.setProperty("--parallax-y", "0");
  }

  if (window.matchMedia("(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)").matches) {
    scene.addEventListener("pointermove", event => {
      if (event.pointerType === "touch") return;
      const bounds = scene.getBoundingClientRect();
      scene.style.setProperty("--parallax-x", String((event.clientX - bounds.left) / bounds.width * 2 - 1));
      scene.style.setProperty("--parallax-y", String((event.clientY - bounds.top) / bounds.height * 2 - 1));
    });
    scene.addEventListener("pointerleave", resetParallax);
  }

  range.addEventListener("input", () => {
    previewAnchor = Number(range.value) === 0 ? null : previewAnchor ?? new Date();
    refresh();
  });
  zoom.addEventListener("click", () => setZoom(scene.dataset.zoom !== "true"));
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) refresh();
  });
  window.setInterval(() => {
    if (!document.hidden && previewAnchor === null) refresh();
  }, 60_000);

  if (window.ResizeObserver) {
    const resize = new ResizeObserver(() => {
      if (observation) setCompass(observation.azimuth);
      scheduleRender(130);
    });
    resize.observe(canvas);
    resize.observe(scene);
  } else {
    window.addEventListener("resize", () => {
      if (observation) setCompass(observation.azimuth);
      scheduleRender(130);
    });
  }

  async function loadSurface() {
    try {
      renderer = await window.SuwonMoonRenderer.create(canvas);
      zoom.disabled = calculationFailed;
      scheduleRender(0);
    } catch (error) {
      console.error("달 표면 자료를 불러오지 못했습니다.", error);
      surfaceFailed = true;
      scene.dataset.render = "failed";
      updateStatus();
    }
  }

  drawScenery();
  refresh();
  loadSurface();
})();
