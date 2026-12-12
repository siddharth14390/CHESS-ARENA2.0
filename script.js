
/* =========================================
   CHESS ARENA 3.0
   Computer Chess + Supabase Auth + Multiplayer
========================================= */

/* 1. SUPABASE CONFIGURATION
   File 4 mein SQL setup karenge.
   Yahan apne project URL aur anon key daalna.
*/

const SUPABASE_URL = "https://kthdpdpiffgqhabtylls.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_1s4h2WcPsbHJv-mVIj_Srw_CkWHvMoM";

const SUPABASE_READY =
  !SUPABASE_URL.startsWith("https://kthdpdpiffgqhabtylls.supabase.co") &&
  !SUPABASE_ANON_KEY.startsWith("sb_publishable_1s4h2WcPsbHJv-mVIj_Srw_CkWHvMoM");

const supabaseClient =
  SUPABASE_READY && window.supabase
    ? window.supabase.createClient(
        SUPABASE_URL,
        SUPABASE_ANON_KEY
      )
    : null;


/* 2. GLOBAL VARIABLES */

const $ = id => document.getElementById(id);

const chessAvailable = typeof window.Chess === "function";

let authUser = null;
let activePage = "home";

let computerGame = chessAvailable ? new Chess() : null;
let selectedSquare = null;
let lastMove = null;

let engine = null;
let engineReady = false;
let engineBusy = false;
let engineLoading = false;

let room = null;
let roomChannel = null;
let roomPoll = null;

let myRoomColor = "w";
let onlineGame = null;
let onlineSelected = null;

const glyphs = {
  wk: "♔", wq: "♕", wr: "♖",
  wb: "♗", wn: "♘", wp: "♙",
  bk: "♚", bq: "♛", br: "♜",
  bb: "♝", bn: "♞", bp: "♟"
};


/* 3. NOTIFICATION */

function toast(message) {
  const el = $("toast");
  if (!el) {
    alert(message);
    return;
  }

  el.textContent = message;
  el.classList.add("show");

  clearTimeout(toast.timer);

  toast.timer = setTimeout(() => {
    el.classList.remove("show");
  }, 3200);
}


/* 4. PAGE NAVIGATION */

function showPage(name) {
  activePage = name;

  document.querySelectorAll(".page").forEach(page => {
    page.classList.toggle(
      "active",
      page.id === "page-" + name
    );
  });

  document.querySelectorAll(".nav-item").forEach(button => {
    button.classList.toggle(
      "active",
      button.dataset.page === name
    );
  });

  const titles = {
    home: "Welcome to the arena",
    computer: "Play computer",
    online: "Multiplayer arena",
    puzzles: "Chess puzzles"
  };

  $("pageTitle").textContent = titles[name] || "Chess Arena";

  window.scrollTo({
    top: 0,
    behavior: "smooth"
  });

  if (name === "computer") {
    renderComputer();
  }
}

document.querySelectorAll("[data-page]").forEach(button => {
  button.addEventListener("click", () => {
    showPage(button.dataset.page);
  });
});

document.querySelectorAll("[data-goto]").forEach(button => {
  button.addEventListener("click", () => {
    showPage(button.dataset.goto);
  });
});

$("heroPlay").addEventListener("click", () => {
  const button = $("heroPlay");

  button.classList.add("pressed");

  setTimeout(() => {
    button.classList.remove("pressed");
    showPage("computer");
  }, 180);
});


/* 5. USER PROFILE */

function setProfile(user) {
  authUser = user;

  const name =
    user?.user_metadata?.full_name ||
    user?.email?.split("@")[0] ||
    "Guest player";

  const initial = (name[0] || "?").toUpperCase();

  $("sideName").textContent = name;
  $("sideStatus").textContent =
    user ? "Account connected" : "Playing as guest";

  $("sideAvatar").textContent = initial;
  $("topAvatar").textContent = initial;

  $("topAuthText").textContent =
    user ? "Account" : "Sign in";

  $("computerUserName").textContent = name;
  $("computerUserAvatar").textContent = initial;

  $("onlineUserName").textContent = name;
  $("onlineUserAvatar").textContent = initial;
}


/* 6. LOGIN SYSTEM */

function openAuth() {
  if (authUser) {
    if (confirm("Sign out of Chess Arena?")) {
      signOut();
    }
    return;
  }

  $("authModal").classList.remove("hidden");
  $("authMessage").textContent = "";
}

$("authOpen").addEventListener("click", openAuth);
$("topAuth").addEventListener("click", openAuth);

$("authClose").addEventListener("click", () => {
  $("authModal").classList.add("hidden");
});

$("authModal").addEventListener("click", event => {
  if (event.target === $("authModal")) {
    $("authModal").classList.add("hidden");
  }
});

function requireBackend() {
  if (!supabaseClient) {
    toast("First configure Supabase in script.js.");
    openAuth();
    return false;
  }

  if (!authUser) {
    openAuth();
    toast("Please sign in first.");
    return false;
  }

  return true;
}

async function signOut() {
  if (supabaseClient) {
    await supabaseClient.auth.signOut();
  }

  setProfile(null);
  toast("Signed out.");
}


/* GOOGLE LOGIN */

$("googleSignIn").addEventListener("click", async () => {
  if (!supabaseClient) {
    $("authMessage").textContent =
      "Add your Supabase URL and anon key in script.js first.";
    return;
  }

  const { error } =
    await supabaseClient.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: location.origin + location.pathname
      }
    });

  if (error) {
    $("authMessage").textContent = error.message;
  }
});


/* EMAIL LOGIN / SIGNUP */

$("emailForm").addEventListener("submit", async event => {
  event.preventDefault();

  if (!supabaseClient) {
    $("authMessage").textContent =
      "Supabase configuration is required.";
    return;
  }

  const email = $("emailInput").value.trim();
  const password = $("passwordInput").value;

  if (!email || password.length < 6) {
    $("authMessage").textContent =
      "Enter a valid email and password of at least 6 characters.";
    return;
  }

  const button = $("emailSubmit");

  button.disabled = true;
  button.textContent = "PLEASE WAIT…";

  let result =
    await supabaseClient.auth.signInWithPassword({
      email,
      password
    });

  if (
    result.error &&
    /invalid login credentials/i.test(result.error.message)
  ) {
    result = await supabaseClient.auth.signUp({
      email,
      password
    });

    if (!result.error && !result.data.session) {
      $("authMessage").textContent =
        "Check your email to confirm your account.";
    }
  }

  if (result.error) {
    $("authMessage").textContent = result.error.message;
  } else if (result.data.user) {
    setProfile(result.data.user);

    if (result.data.session) {
      $("authModal").classList.add("hidden");
      toast("Welcome to Chess Arena!");
    }
  }

  button.disabled = false;
  button.textContent = "SIGN IN / CREATE ACCOUNT";
});


/* RESTORE LOGIN SESSION */

if (supabaseClient) {
  supabaseClient.auth.getSession().then(({ data, error }) => {
    if (!error) {
      setProfile(data.session?.user || null);
    }
  });

  supabaseClient.auth.onAuthStateChange((_event, session) => {
    setProfile(session?.user || null);
  });
} else {
  setProfile(null);
}


/* 7. CHESS BOARD */

function pieceKey(piece) {
  return (piece.color === "w" ? "w" : "b") + piece.type;
}

function renderBoard(
  element,
  game,
  selected,
  onSquare,
  orientation = "w",
  last = null
) {
  if (!element || !game) return;

  element.innerHTML = "";

  const files =
    orientation === "w" ? "abcdefgh" : "hgfedcba";

  const ranks =
    orientation === "w" ? "87654321" : "12345678";

  for (const rank of ranks) {
    for (const file of files) {
      const square = file + rank;
      const piece = game.get(square);

      const button = document.createElement("button");

      button.type = "button";
      button.className =
        "square " +
        (
          (files.indexOf(file) + ranks.indexOf(rank)) % 2 === 0
            ? "light"
            : "dark"
        );

      button.dataset.square = square;

      if (selected === square) {
        button.classList.add("selected");
      }

      if (last && (last.from === square || last.to === square)) {
        button.classList.add("last");
      }

      if (piece) {
        const span = document.createElement("span");

        span.textContent = glyphs[pieceKey(piece)];

        span.className =
          piece.color === "w"
            ? "piece-white"
            : "piece-black";

        button.appendChild(span);
      }

      if (selected) {
        const moves = game.moves({
          square: selected,
          verbose: true
        });

        const target = moves.find(move => move.to === square);

        if (target) {
          button.classList.add("legal");

          if (target.captured) {
            button.classList.add("capture");
          }
        }
      }

      button.addEventListener("click", () => {
        onSquare(square);
      });

      element.appendChild(button);
    }
  }
}


/* MOVE HISTORY */

function renderMoves(element, game) {
  if (!element || !game) return;

  const history = game.history();

  if (!history.length) {
    element.innerHTML =
      '<span class="muted">Moves will appear here.</span>';
    return;
  }

  let html = "";

  for (let i = 0; i < history.length; i += 2) {
    html += `
      <div class="move-pair">
        <span>${i / 2 + 1}.</span>
        <span>${history[i] || ""}</span>
        <span>${history[i + 1] || ""}</span>
      </div>
    `;
  }

  element.innerHTML = html;
  element.scrollTop = element.scrollHeight;
}


/* GAME STATUS */

function statusText(game) {
  if (game.isCheckmate()) {
    return "Checkmate — " +
      (game.turn() === "w" ? "Black" : "White") +
      " wins.";
  }

  if (game.isStalemate()) return "Draw — stalemate.";
  if (game.isThreefoldRepetition()) return "Draw — repetition.";
  if (game.isInsufficientMaterial()) return "Draw — insufficient material.";
  if (game.isDraw()) return "Game drawn.";

  return (
    (game.turn() === "w" ? "White" : "Black") +
    " to move" +
    (game.isCheck() ? " · Check" : "")
  );
}


/* 8. COMPUTER GAME */

function renderComputer() {
  renderBoard(
    $("computerBoard"),
    computerGame,
    selectedSquare,
    computerClick,
    $("playerColor").value,
    lastMove
  );

  renderMoves($("computerMoves"), computerGame);

  $("computerStatus").textContent =
    statusText(computerGame);

  $("undoComputer").disabled =
    computerGame.history().length === 0;
}


function computerClick(square) {
  if (
    engineBusy ||
    computerGame.isGameOver()
  ) return;

  const playerColor = $("playerColor").value;
  const piece = computerGame.get(square);

  if (computerGame.turn() !== playerColor) return;

  if (selectedSquare) {
    let move = null;

    try {
      move = computerGame.move({
        from: selectedSquare,
        to: square,
        promotion: "q"
      });
    } catch (error) {}

    if (move) {
      lastMove = {
        from: move.from,
        to: move.to
      };

      selectedSquare = null;
      renderComputer();

      if (!computerGame.isGameOver()) {
        engineMove();
      }

      return;
    }
  }

  if (piece && piece.color === computerGame.turn()) {
    selectedSquare = square;
  } else {
    selectedSquare = null;
  }

  renderComputer();
}


/* NEW GAME */

function newComputer() {
  computerGame = new Chess();

  selectedSquare = null;
  lastMove = null;
  engineBusy = false;

  renderComputer();

  if ($("playerColor").value === "b") {
    engineMove();
  }
}

$("newComputer").addEventListener("click", newComputer);

$("playerColor").addEventListener("change", newComputer);

$("engineLevel").addEventListener("change", () => {
  toast("Engine strength updated.");
});


/* UNDO */

$("undoComputer").addEventListener("click", () => {
  if (engineBusy) return;

  computerGame.undo();

  if (computerGame.history().length) {
    computerGame.undo();
  }

  selectedSquare = null;
  lastMove = null;

  renderComputer();
});


/* COPY FEN */

$("copyFen").addEventListener("click", async () => {
  const fen = computerGame.fen();

  try {
    await navigator.clipboard.writeText(fen);
    toast("FEN copied!");
  } catch (error) {
    toast(fen);
  }
});


/* 9. STOCKFISH ENGINE
   The external worker requires internet access.
*/

function loadEngine() {
  if (engine || engineLoading) return;

  engineLoading = true;

  try {
    engine = new Worker(
      "https://cdn.jsdelivr.net/npm/stockfish.js@10.0.2/stockfish.wasm.js"
    );

    engine.onmessage = event => {
      const line = String(event.data);

      if (line === "uciok") {
        engine.postMessage("isready");
      }

      if (line === "readyok") {
        engineReady = true;
        engineLoading = false;

        if (
          computerGame.turn() !== $("playerColor").value &&
          !computerGame.isGameOver()
        ) {
          engineMove();
        }
      }

      if (line.startsWith("bestmove")) {
        const uci = line.split(/\s+/)[1];

        engineBusy = false;

        if (uci && uci !== "(none)") {
          const move = computerGame.move({
            from: uci.slice(0, 2),
            to: uci.slice(2, 4),
            promotion: uci[4] || "q"
          });

          if (move) {
            lastMove = {
              from: move.from,
              to: move.to
            };
          }
        }

        renderComputer();
      }
    };

    engine.onerror = () => {
      engineLoading = false;
      engineBusy = false;
      toast("Stockfish failed to load. Check the internet connection.");
    };

    engine.postMessage("uci");

  } catch (error) {
    engineLoading = false;
    toast("Could not start Stockfish.");
  }
}


function engineMove() {
  if (
    !computerGame ||
    computerGame.isGameOver() ||
    engineBusy
  ) return;

  if (!engine) {
    loadEngine();
    $("computerStatus").textContent =
      "Loading Stockfish engine…";
    return;
  }

  if (!engineReady) {
    $("computerStatus").textContent =
      "Preparing Stockfish…";
    return;
  }

  engineBusy = true;

  $("computerStatus").textContent =
    "Stockfish is thinking…";

  const level = Number($("engineLevel").value);

  engine.postMessage(
    "setoption name Skill Level value " +
    Math.max(0, Math.min(20, level))
  );

  engine.postMessage(
    "position fen " + computerGame.fen()
  );

  const depth =
    level <= 2 ? 5 :
    level <= 7 ? 9 :
    level <= 12 ? 13 :
    level <= 17 ? 16 : 20;

  engine.postMessage("go depth " + depth);
}


/* 10. MULTIPLAYER HELPERS */

function roomCode() {
  return Math.random()
    .toString(36)
    .slice(2, 8)
    .toUpperCase();
}


/* CREATE PRIVATE ROOM */

async function createRoom() {
  if (!requireBackend()) return;

  const code = roomCode();

  const { data, error } =
    await supabaseClient
      .from("chess_rooms")
      .insert({
        code,
        white_id: authUser.id,
        fen: new Chess().fen(),
        pgn: "",
        status: "waiting"
      })
      .select()
      .single();

  if (error) {
    toast("Could not create room: " + error.message);
    return;
  }

  await enterRoom(data, "w");

  $("roomStatus").textContent =
    "Room created. Share this code: " + code;
}

$("createRoom").addEventListener("click", createRoom);


/* JOIN PRIVATE ROOM */

async function joinRoom() {
  if (!requireBackend()) return;

  const code = $("roomCode").value.trim().toUpperCase();

  if (!code) {
    toast("Enter a room code.");
    return;
  }

  const { data, error } =
    await supabaseClient
      .from("chess_rooms")
      .select("*")
      .eq("code", code)
      .eq("status", "waiting")
      .maybeSingle();

  if (error || !data) {
    toast("Room not found or already full.");
    return;
  }

  if (data.white_id === authUser.id) {
    toast("You created this room. Join using another account.");
    return;
  }

  const { data: updated, error: updateError } =
    await supabaseClient
      .from("chess_rooms")
      .update({
        black_id: authUser.id,
        status: "playing"
      })
      .eq("id", data.id)
      .eq("status", "waiting")
      .select()
      .single();

  if (updateError || !updated) {
    toast("Someone may have joined this room already.");
    return;
  }

  await enterRoom(updated, "b");
}

$("joinRoom").addEventListener("click", joinRoom);


/* 11. ENTER ONLINE ROOM */

async function enterRoom(data, color) {
  room = data;
  myRoomColor = color;

  onlineGame = new Chess(data.fen || undefined);
  onlineSelected = null;

  $("activeRoomCode").textContent = "#" + data.code;

  $("myColor").textContent =
    color === "w" ? "White" : "Black";

  $("opponentColor").textContent =
    color === "w" ? "Black" : "White";

  $("opponentName").textContent =
    data.black_id ? "Opponent connected" : "Waiting for opponent";

  $("onlineGame").classList.remove("hidden");

  $("roomStatus").textContent =
    "Connected to room " + data.code;

  renderOnline();

  if (roomChannel) {
    await supabaseClient.removeChannel(roomChannel);
  }

  roomChannel = supabaseClient
    .channel("room-" + data.id)
    .on(
      "postgres_changes",
      {
        event: "UPDATE",
        schema: "public",
        table: "chess_rooms",
        filter: "id=eq." + data.id
      },
      payload => syncRoom(payload.new)
    )
    .subscribe();

  clearInterval(roomPoll);

  roomPoll = setInterval(async () => {
    if (!room) return;

    const { data: fresh, error } =
      await supabaseClient
        .from("chess_rooms")
        .select("*")
        .eq("id", room.id)
        .single();

    if (!error && fresh) {
      syncRoom(fresh);
    }
  }, 3500);
}


/* SYNC OPPONENT MOVES */

function syncRoom(data) {
  if (!room || data.id !== room.id) return;

  room = data;

  if (
    data.fen &&
    onlineGame &&
    data.fen !== onlineGame.fen()
  ) {
    try {
      onlineGame.load(data.fen);
    } catch (error) {
      console.error("Invalid game position:", error);
    }
  }

  $("opponentName").textContent =
    data.black_id ? "Opponent connected" : "Waiting for opponent";

  renderOnline();
}


/* RENDER ONLINE GAME */

function renderOnline() {
  if (!onlineGame) return;

  renderBoard(
    $("onlineBoard"),
    onlineGame,
    onlineSelected,
    onlineClick,
    myRoomColor,
    onlineGame.history({ verbose: true }).slice(-1)[0]
  );

  renderMoves($("onlineMoves"), onlineGame);

  $("onlineStatus").textContent =
    statusText(onlineGame) +
    (
      onlineGame.turn() === myRoomColor
        ? " · Your move"
        : " · Opponent's turn"
    );
}


/* ONLINE MOVE */

async function onlineClick(square) {
  if (
    !room ||
    !onlineGame ||
    onlineGame.isGameOver() ||
    onlineGame.turn() !== myRoomColor
  ) return;

  const piece = onlineGame.get(square);

  if (onlineSelected) {
    let move = null;

    try {
      move = onlineGame.move({
        from: onlineSelected,
        to: square,
        promotion: "q"
      });
    } catch (error) {}

    if (move) {
      onlineSelected = null;
      renderOnline();

      const { error } =
        await supabaseClient
          .from("chess_rooms")
          .update({
            fen: onlineGame.fen(),
            pgn: onlineGame.pgn(),
            status: onlineGame.isGameOver()
              ? "finished"
              : "playing"
          })
          .eq("id", room.id);

      if (error) {
        toast("Move sync failed: " + error.message);
      }

      return;
    }
  }

  if (piece && piece.color === myRoomColor) {
    onlineSelected = square;
  } else {
    onlineSelected = null;
  }

  renderOnline();
}


/* LEAVE ONLINE GAME */

$("leaveRoom").addEventListener("click", async () => {
  clearInterval(roomPoll);

  if (roomChannel) {
    await supabaseClient.removeChannel(roomChannel);
  }

  room = null;
  roomChannel = null;
  onlineGame = null;

  $("onlineGame").classList.add("hidden");

  toast("You left the match.");
});


/* 12. QUICK MATCH */

async function quickMatch() {
  if (!requireBackend()) return;

  const button = $("quickMatch");

  button.disabled = true;
  button.textContent = "SEARCHING…";

  $("queueStatus").textContent =
    "Looking for another player…";

  const { data: waiting, error } =
    await supabaseClient
      .from("chess_rooms")
      .select("*")
      .eq("status", "waiting")
      .neq("white_id", authUser.id)
      .limit(1)
      .maybeSingle();

  if (error) {
    toast("Matchmaking error: