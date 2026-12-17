(function () {
  "use strict";

  var canvas = document.getElementById("graph-bg");
  if (!canvas || !canvas.getContext) return;
  var hero = document.getElementById("hero");
  var ctx = canvas.getContext("2d");

  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  var NODE_COLORS = ["#4aa3c7", "#1b4a5f", "#b9dbf3"];
  var EDGE_COLOR = "74, 163, 199";
  var EDGE_MAX_ALPHA = 0.25;
  var NODE_ALPHA = 0.6;
  var HUB_CHANCE = 0.22;
  var SPEED = 0.18;
  var POINTER_RADIUS = 130;
  var PUSH_STRENGTH = 2.6;
  var POINTER_IDLE_MS = 1400;

  var width = 0, height = 0, dpr = 1;
  var nodes = [];
  var linkDist = 150;
  var pointer = null; // {x, y}
  var pointerTimer = null;
  var rafId = null;
  var running = false;

  function rand(a, b) { return a + Math.random() * (b - a); }

  function sizeCanvas() {
    var rect = hero.getBoundingClientRect();
    width = rect.width;
    height = rect.height;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = width + "px";
    canvas.style.height = height + "px";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    linkDist = Math.max(120, Math.min(195, Math.min(width, height) * 0.24));
  }

  function makeNodes() {
    var area = width * height;
    var count = Math.round(area / 11500);
    count = Math.max(20, Math.min(75, count));
    nodes = [];
    for (var i = 0; i < count; i++) {
      nodes.push({
        x: rand(0, width),
        y: rand(0, height),
        vx: rand(-SPEED, SPEED),
        vy: rand(-SPEED, SPEED),
        r: Math.random() < HUB_CHANCE ? rand(4.6, 6.8) : rand(2, 4.2),
        color: NODE_COLORS[i % NODE_COLORS.length],
      });
    }
  }

  function applyPointerForce(node) {
    if (!pointer) return;
    var dx = node.x - pointer.x;
    var dy = node.y - pointer.y;
    var dist = Math.sqrt(dx * dx + dy * dy);
    if (dist > 0.001 && dist < POINTER_RADIUS) {
      var force = (1 - dist / POINTER_RADIUS) * PUSH_STRENGTH;
      node.x += (dx / dist) * force;
      node.y += (dy / dist) * force;
    }
  }

  function step() {
    for (var i = 0; i < nodes.length; i++) {
      var n = nodes[i];
      n.x += n.vx;
      n.y += n.vy;
      if (n.x < 0 || n.x > width) { n.vx *= -1; n.x = Math.max(0, Math.min(width, n.x)); }
      if (n.y < 0 || n.y > height) { n.vy *= -1; n.y = Math.max(0, Math.min(height, n.y)); }
      applyPointerForce(n);
    }
  }

  function draw() {
    ctx.clearRect(0, 0, width, height);

    for (var i = 0; i < nodes.length; i++) {
      for (var j = i + 1; j < nodes.length; j++) {
        var a = nodes[i], b = nodes[j];
        var dx = a.x - b.x, dy = a.y - b.y;
        var dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < linkDist) {
          var alpha = (1 - dist / linkDist) * EDGE_MAX_ALPHA;
          ctx.strokeStyle = "rgba(" + EDGE_COLOR + ", " + alpha.toFixed(3) + ")";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
      }
    }

    for (var k = 0; k < nodes.length; k++) {
      var node = nodes[k];
      ctx.beginPath();
      ctx.arc(node.x, node.y, node.r, 0, Math.PI * 2);
      ctx.fillStyle = hexToRgba(node.color, NODE_ALPHA);
      ctx.fill();
    }
  }

  function hexToRgba(hex, a) {
    var h = hex.replace("#", "");
    var r = parseInt(h.slice(0, 2), 16);
    var g = parseInt(h.slice(2, 4), 16);
    var b = parseInt(h.slice(4, 6), 16);
    return "rgba(" + r + ", " + g + ", " + b + ", " + a + ")";
  }

  function frame() {
    step();
    draw();
    rafId = requestAnimationFrame(frame);
  }

  function start() {
    if (running) return;
    running = true;
    if (reduceMotion) {
      draw();
    } else {
      rafId = requestAnimationFrame(frame);
    }
  }

  function stop() {
    running = false;
    if (rafId) cancelAnimationFrame(rafId);
    rafId = null;
  }

  function setPointerFromEvent(clientX, clientY) {
    var rect = canvas.getBoundingClientRect();
    pointer = { x: clientX - rect.left, y: clientY - rect.top };
    if (pointerTimer) clearTimeout(pointerTimer);
    pointerTimer = setTimeout(function () { pointer = null; }, POINTER_IDLE_MS);
  }

  function clearPointer() {
    pointer = null;
    if (pointerTimer) clearTimeout(pointerTimer);
  }

  hero.addEventListener("mousemove", function (e) {
    if (reduceMotion) return;
    setPointerFromEvent(e.clientX, e.clientY);
  }, { passive: true });

  hero.addEventListener("mouseleave", clearPointer, { passive: true });

  hero.addEventListener("touchmove", function (e) {
    if (reduceMotion || !e.touches || !e.touches.length) return;
    setPointerFromEvent(e.touches[0].clientX, e.touches[0].clientY);
  }, { passive: true });

  hero.addEventListener("touchstart", function (e) {
    if (reduceMotion || !e.touches || !e.touches.length) return;
    setPointerFromEvent(e.touches[0].clientX, e.touches[0].clientY);
  }, { passive: true });

  hero.addEventListener("touchend", clearPointer, { passive: true });
  hero.addEventListener("touchcancel", clearPointer, { passive: true });

  var resizeTimer = null;
  window.addEventListener("resize", function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () {
      sizeCanvas();
      makeNodes();
      if (reduceMotion) draw();
    }, 150);
  });

  document.addEventListener("visibilitychange", function () {
    if (document.hidden) stop(); else if (!reduceMotion) start();
  });

  if ("IntersectionObserver" in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) { if (!reduceMotion) start(); }
        else stop();
      });
    }, { threshold: 0.05 });
    io.observe(hero);
  } else {
    start();
  }

  sizeCanvas();
  makeNodes();
  if (reduceMotion) draw();
})();
