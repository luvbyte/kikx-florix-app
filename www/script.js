// ===============================
// Florix JS Runtime
// ===============================

const kikxApp = new kikxSdk.createClientApp();
const _tasker = new kikxSdk.TaskerService(kikxApp);
const _invoker = new kikxSdk.Invoker(kikxApp);

let mainTask = "neko";

function _deepCleanObject(obj) {
  for (let key in obj) {
    if (obj.hasOwnProperty(key)) {
      let value = obj[key];

      // Recursively clean if it's an object or array
      if (typeof value === "object" && value !== null) {
        _deepCleanObject(value);
      }

      // Delete the key from the parent object
      delete obj[key];
    }
  }
}

// ========== ELEMENTS ==========

const $panel = $("#panel");

const $taskInputPanel = $("#task-input-panel");
const $taskInputBox = $("#task-input-box");

const $taskTitle = $("#task-title");

let rawOutputPanel = $panel;

function resetPanelClass() {
  $panel.attr(
    "class",
    "flex-1 relative flex flex-col bg-black/40 w-full border border-white text-white text-xs overflow-auto rounded-lg rounded-tl-none rounded-br-none"
  );
}

// ========== GLOBAL STATE ==========

const ansi_up = new AnsiUp();
ansi_up.use_classes = true;

let currentTask = null;
let runningScript = "";

// usefull for scripts
const tempObjects = {};
const AppConfig = {
  rawOutput: true, // should append to panel

  parseAnsi: true, // for raw output from process
  useDomPurify: true, // Dom purify
  rawOutputHTML: false, // Html code * / Text
  ignoreFlxEvents: false, // Ignore / Drop flx-events

  blockUserKillTask: false, // stop user kill task
  blockUserInput: true, // Blocks user input
  blockUserClear: true, // clear button at top

  autoAppendScroll: true, // auto scrolls on append text
  sendMessageEvents: false // Send post message events as input
};

// ========== CONFIG HELPERS ==========
const blockUserInput = (block = true) => {
  AppConfig.blockUserInput = block;
};

const blockUserClear = (block = true) => {
  AppConfig.blockUserClear = block;
  $("#panel-clear-btn").toggle(!block);
};

const setRawOutput = (enable = true) => {
  AppConfig.rawOutput = enable;
};

const setParseAnsi = (enable = true) => {
  AppConfig.parseAnsi = enable;
};

const setDomPurify = (enable = true) => {
  AppConfig.useDomPurify = enable;
};

const setIgnoreFlxEvents = (enable = false) => {
  AppConfig.ignoreFlxEvents = enable;
};

const setAutoAppendScroll = (enable = true) => {
  AppConfig.autoAppendScroll = enable;
};

const blockUserKillTask = (block = true) => {
  AppConfig.blockUserKillTask = block;
};

const setRawOutputHTML = (block = true) => {
  AppConfig.rawOutputHTML = block;
};

const setRawOutputPanel = selector => {
  rawOutputPanel = $(selector);
};

const setSendMessageEvents = (enable = false) => {
  AppConfig.sendMessageEvents = enable;
};

// After every script complete set defaults
const setAppDefaultConfig = () => {
  setRawOutput(true);

  setParseAnsi(true);
  setDomPurify(true);
  setRawOutputHTML(false);
  setIgnoreFlxEvents(false);

  blockUserInput(true);
  blockUserClear(true);
  blockUserKillTask(false);
  setAutoAppendScroll(true);
  setSendMessageEvents(false);

  resetPanelClass();

  rawOutputPanel = $panel;
  _deepCleanObject(tempObjects);
};

function setConfig(name, enable) {
  const maps = {
    blockUserInput,
    blockUserClear,
    setParseAnsi,
    setDomPurify,
    setRawOutput,
    setIgnoreFlxEvents,
    blockUserKillTask,
    setRawOutputHTML,
    setAutoAppendScroll,
    setSendMessageEvents
  };

  return (maps[name] || (() => {}))(Boolean(enable));
}

// ========== UI HELPERS ==========
function scrollToBottom(selector = null) {
  const $el = selector ? $(selector) : $panel;

  const scrollHeight = $el.prop("scrollHeight");
  const scrollTop = $el.scrollTop();
  const clientHeight = $el.innerHeight();

  if (scrollHeight - (scrollTop + clientHeight) < 400) {
    $el.scrollTop(scrollHeight);
  }
}

function scrollToTop(selector) {
  $(selector).scrollTop(0);
}

// This is usefull for backend html code injection for vframe
function sendArgsJSON(...args) {
  sendInput(JSON.stringify(args));
}

// force clears even clear blocked
function clearPanel(force = false) {
  if (!AppConfig.blockUserClear || force) {
    $panel.empty();
  }
}

// Hide input panel
function hideInputPanel() {
  $taskInputPanel.hide();
}

// Ask user input
function askInput(placeholder = "", focus = false, effect = null) {
  if (AppConfig.blockUserInput) {
    return sendError("Input blocked: blockUserInput is true");
  }

  effect && $taskInputPanel.addClass(`animate__animated animate__${effect}`);

  $taskInputPanel.show();
  $taskInputBox.attr("placeholder", placeholder);

  if (focus) {
    $taskInputBox.focus();
  }
}

// Copy Text
function copyText(text) {
  navigator.clipboard.writeText(text);
}

// App Invoke
function invoke(action, payload) {
  _invoker._invoke(action, payload);
}

// Alert
function notify(message, type = "info", priority = "normal") {
  kikxApp.system.alert(message, {
    type,
    priority
  });
}

// Ask File Picker
async function filePicker(
  path = null,
  type = "file",
  title = null,
  accept = null
) {
  try {
    const res = await _invoker.filePicker({ path, type, title, accept });

    if (!res) {
      sendEvent("filepicker:none", null);
    } else if (type === "file") {
      sendEvent("filepicker:file", res.kikxpath);
    } else if (type === "files") {
      sendEvent(
        "filepicker:files",
        res.map(file => file.kikxpath)
      );
    } else if (type === "directory") {
      sendEvent("filepicker:directory", res);
    } else {
      throw new Error("Invalid picker type");
    }
  } catch (e) {
    sendEvent("filepicker:error", e.toString());
  }
}

// Update element
function updateElement(selector, content, tp) {
  const el = $(selector);

  switch (tp) {
    case "value":
      el.val(content);
      break;

    case "text":
      el.text(content);
      break;

    case "html":
      el.html(content);
      break;

    case "append":
      el.append(content);
      break;

    case "prepend":
      el.prepend(content);
      break;

    case "before":
      el.before(content);
      break;

    case "after":
      el.after(content);
      break;

    case "attr":
      el.attr(content);
      break;

    case "removeAttr":
      el.removeAttr(content);
      break;

    case "prop":
      el.prop(content);
      break;

    case "css":
      el.css(content);
      break;

    case "addClass":
      el.addClass(content);
      break;

    case "removeClass":
      el.removeClass(content);
      break;

    case "toggleClass":
      el.toggleClass(content);
      break;

    case "show":
      el.show();
      break;

    case "hide":
      el.hide();
      break;

    case "toggle":
      el.toggle();
      break;

    case "empty":
      el.empty();
      break;

    case "remove":
      el.remove();
      break;
  }
}

// Get target
function getTarget(selector) {
  if (!selector) return window;

  return document.getElementById(selector);
}

// Call function with args
function callFunc(selector, expression, args = []) {
  let obj = getTarget(selector);

  if (!obj) return null;

  const parts = expression.split(".");

  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    const value = obj[part];

    if (typeof value === "function") {
      obj = value.apply(obj, args);
    } else {
      obj = value;
    }
  }

  return obj;
}

// Set value
function setVal(selector, expression, val) {
  let obj = getTarget(selector);

  if (!obj) return null;

  const parts = expression.split(".");

  for (let i = 0; i < parts.length - 1; i++) {
    obj = obj[parts[i]];
  }

  const key = parts[parts.length - 1];
  obj[key] = val;

  return obj;
}

// Eval code
function codeEval(code) {
  try {
    eval(code);
  } catch (e) {
    console.error("Error in eval", e);
  }
}

const setTaskName = () => {
  $taskTitle.text(runningScript.split(" ")[0].toUpperCase());
};

const setSubTaskName = (name = null) => {
  setTaskName();

  if (name) {
    // Ensure no injection by using jQuery's .text() for plain text and .append() for styling
    const baseText = $taskTitle.text().split(":")[0]; // Remove any previous suffix
    $taskTitle.text(baseText); // Reset text content

    // Create a span with white text using Tailwind, safely add name
    const $styledName = $("<span></span>")
      .addClass("text-white/60")
      .text(` ${name.toUpperCase()}`);

    $taskTitle.append($styledName); // Append the styled name safely
  }
};

const setScript = name => {
  runningScript = `neko "${name}"`;
};

function _runFunc(name, args) {
  const exposed = {
    askInput,
    copyText,
    invoke,
    notify,
    codeEval,
    setScript,
    setSubTaskName,
    //
    setConfig,
    setRawOutputPanel,
    setAppDefaultConfig,
    // UI
    clearPanel,
    hideInputPanel,
    scrollToTop,
    scrollToBottom,
    updateElement,
    // Js
    callFunc,
    setVal,
    filePicker
  };
  try {
    return (exposed[name] || (() => {}))(...args);
  } catch (e) {
    console.log("Error on run_func: ", e);
  }
}

// ========== TASK OUTPUT HANDLER ==========
function exec(outputText) {
  // Handles non-JSON or unrecognized events
  function _defaultOutput(text) {
    if (!AppConfig.rawOutput) return;

    let content = text;

    // ANSI parsing
    if (AppConfig.parseAnsi) {
      content = ansi_up.ansi_to_html(content);
    }

    // DOMPurify sanitization
    if (AppConfig.useDomPurify) {
      content = DOMPurify.sanitize(content, {
        FORBID_TAGS: ["script", "iframe", "object", "embed"]
      });
    }

    let element;

    // If both features are disabled
    if (!AppConfig.parseAnsi && !AppConfig.useDomPurify) {
      if (AppConfig.rawOutputHTML) {
        element = $("<div>").html(content);
      } else {
        element = $("<div>").text(content);
      }
    } else {
      element = $("<div>").html(content);
    }

    rawOutputPanel.append(element);

    if (AppConfig.autoAppendScroll) scrollToBottom();
  }

  // If not an flx event
  if (!outputText.startsWith("!flx-event:")) {
    return _defaultOutput(outputText);
  } else if (AppConfig.ignoreFlxEvents) {
    // Force ignore flx events
    return;
  }

  const { event, payload } = JSON.parse(outputText.slice(11));

  if (!event) return;

  _runFunc(payload.name, payload.args);
}

// ========== TASK CONTROL ==========
function sendInput(cmd) {
  try {
    if (currentTask && cmd.toString().length > 0) {
      currentTask.send(cmd.toString());
    }
  } catch (e) {
    console.log(e);
  }
}

function sendEvent(event, payload) {
  sendInput(JSON.stringify({ event, payload }));
}

function sendError(error) {
  sendEvent("error", error);
}

async function runFlorixTask(cmd) {
  if (currentTask || !cmd) return;
  runningScript = cmd;

  $panel.html(`
    <div class="w-full h-full bg-gray-800/40 flex flex-col justify-center items-center font-bold ">
      <div class="border-b w-6 h-6 animate-spin rounded-full"></div>
    </div>
  `);

  setTaskName();

  let errorFlag = false;
  let successFlag = false;

  currentTask = _tasker.createTask(cmd);
  await currentTask.init({ canSudo: true });

  currentTask.on(({ status, output }) => {
    switch (status) {
      case "started": // on running
        successFlag = true;

        $("#task-reload-btn").hide();
        $("#task-home-btn").hide();

        $("#task-stop-btn").show();
        $("#task-run-btn").hide();

        $("#task-name-input").hide();

        $taskTitle.css("color", "#66d9e8");

        break;

      case "ended": // on stoped
        setAppDefaultConfig();
        $taskInputPanel.hide();

        $("#task-reload-btn").show();
        $("#task-home-btn").show();

        $("#task-stop-btn").hide();
        $("#task-run-btn").show();

        $("#task-name-input").show();
        if (!errorFlag) $taskTitle.css("color", "#71dd8a");

        scrollToBottom();

        // Cleanup
        _tasker.removeTask(currentTask);
        currentTask = null;
        break;

      case "output":
        try {
          exec(output.message);
        } catch (e) {
          console.error("Error on execute output", e);
        }
        break;

      case "error":
        errorFlag = true;
        $taskTitle.css("color", "#f28b82");
        $panel.text(`Error: ${output}`);
        break;
    }
  });

  await currentTask.run();
}

// Home button
function runMainTask() {
  runFlorixTask(mainTask);
}

function killTask() {
  if (currentTask && !AppConfig.blockUserKillTask) {
    currentTask.kill();
  }
}

function _sendUserInput() {
  const cmd = $taskInputBox.val().trim();
  if (!cmd || AppConfig.blockUserInput) return;

  sendInput(cmd);
  $taskInputBox.val("");
  // $taskInputPanel.removeClass("border-blue-500");
  $taskInputPanel.removeClass(function (i, c) {
    return c
      .split(" ")
      .filter(className => className.startsWith("animate__"))
      .join(" ");
  });

  $taskInputBox.focus();
}

// used for
const utils = {
  getEventObject(event) {
    if (!event) return null;

    return {
      type: event.type, // e.g. 'click'
      target: {
        tagName: event.target.tagName, // e.g. 'BUTTON'
        id: event.target.id || null,
        className: event.target.className || null,
        name: event.target.name || null,
        value: event.target.value || null,
        dataset: { ...event.target.dataset } // data-* attributes
      },
      timestamp: event.timeStamp, // when the event occurred
      coordinates: {
        x: event.clientX || null, // mouse X position
        y: event.clientY || null // mouse Y position
      },
      key: event.key || null, // for keyboard events
      ctrlKey: event.ctrlKey || false,
      shiftKey: event.shiftKey || false,
      altKey: event.altKey || false,
      metaKey: event.metaKey || false
    };
  }
};
// ========== UI EVENTS ==========

const _startFlorixTask = () => {
  const cmd = $("#task-name-input").val().trim();
  if (!cmd) return;

  $("#task-name-input").val("");
  runFlorixTask(cmd);
};

$(() => {
  $("#task-run-btn").on("click", () => _startFlorixTask());

  $("#task-name-input").on("keydown", function (event) {
    if (event.key === "Enter" || event.keyCode === 13) {
      _startFlorixTask();
    }
  });

  $("#task-reload-btn").on("click", () => {
    runFlorixTask(runningScript);
  });

  $taskInputBox.on("keydown", function (event) {
    if (event.key === "Enter" || event.keyCode === 13) {
      _sendUserInput();
    }
  });
});

// ========== APP INITIALIZATION ==========
kikxApp.on("reconnected", () => {
  $("#loading-screen").fadeOut();
});

kikxApp.on("ws:onclose", () => {
  $("#loading-screen").show();
});

kikxApp.run(() => {
  window.addEventListener("message", event => {
    // Block parent ui events
    if (event.source === window.parent || !AppConfig.sendMessageEvents) return;
    // Send as string
    try {
      sendInput("!!__message__!!" + JSON.stringify(event.data));
    } catch (_) {
      // ignore errors
    }
  });

  runFlorixTask(mainTask);
});

requestWakeLock();
