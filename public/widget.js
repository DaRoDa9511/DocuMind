/*! DocuMind embeddable widget */
(function () {
  var script = document.currentScript;
  if (!script || window.__documindLoaded) return;
  window.__documindLoaded = true;

  var key = script.getAttribute("data-key");
  if (!key) return console.warn("[DocuMind] Missing data-key on the widget script tag.");
  var color = script.getAttribute("data-color") || "#4f46e5";
  var origin = new URL(script.src).origin;

  var button = document.createElement("button");
  button.setAttribute("aria-label", "Open chat");
  button.style.cssText =
    "position:fixed;bottom:20px;right:20px;width:56px;height:56px;border-radius:50%;border:none;cursor:pointer;" +
    "box-shadow:0 8px 24px rgba(0,0,0,.2);z-index:2147483646;display:flex;align-items:center;justify-content:center;background:" +
    color;
  var chatIcon =
    '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>';
  var closeIcon =
    '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>';
  button.innerHTML = chatIcon;

  var frame = document.createElement("iframe");
  frame.title = "Chat assistant";
  var frameBase =
    "position:fixed;border:none;box-shadow:0 12px 40px rgba(0,0,0,.25);z-index:2147483647;background:white;";
  var desktop =
    "bottom:88px;right:20px;width:380px;height:560px;max-width:calc(100vw - 40px);max-height:calc(100vh - 110px);border-radius:16px;";
  // Phones: full width above the button so the chat stays readable.
  // (iframes don't stretch between top/bottom, so the height is explicit; dvh wins where supported)
  var mobile =
    "left:0;top:0;width:100%;height:calc(100vh - 88px);height:calc(100dvh - 88px);border-radius:0 0 16px 16px;";

  var open = false;
  function layout() {
    frame.style.cssText =
      frameBase + (window.innerWidth < 480 ? mobile : desktop) + "display:" + (open ? "block" : "none") + ";";
  }
  layout();
  window.addEventListener("resize", layout);

  button.addEventListener("click", function () {
    open = !open;
    if (open && !frame.src) frame.src = origin + "/embed/" + encodeURIComponent(key);
    layout();
    button.innerHTML = open ? closeIcon : chatIcon;
    button.setAttribute("aria-label", open ? "Close chat" : "Open chat");
    button.setAttribute("aria-expanded", String(open));
  });
  button.setAttribute("aria-expanded", "false");

  document.body.appendChild(frame);
  document.body.appendChild(button);
})();
