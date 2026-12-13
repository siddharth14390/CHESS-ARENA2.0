
const game = new Chess();

const board = document.getElementById("board");

let selected = null;
let flipped = false;
let botThinking = false;
let engine = null;

const pieces = {
    w: {
        k: "♔", q: "♕", r: "♖",
        b: "♗", n: "♘", p: "♙"
    },
    b: {
        k: "♚", q: "♛", r: "♜",
        b: "♝", n: "♞", p: "♟"
    }
};

function drawBoard() {
    board.innerHTML = "";

    const ranks = flipped
        ? [1,2,3,4,5,6,7,8]
        : [8,7,6,5,4,3,2,1];

    const files = flipped
        ? ["h","g","f","e","d","c","b","a"]
        : ["a","b","c","d","e","f","g","h"];

    ranks.forEach((rank, row) => {
        files.forEach((file, col) => {

            const square = file + rank;
            const piece = game.get(square);

            const div = document.createElement("div");

            div.className = "square " +
                ((row + col) % 2 === 0 ? "light" : "dark");

            if (selected === square) {
                div.classList.add("selected");
            }

            const moves = selected
                ? game.moves({
                    square: selected,
                    verbose: true
                })
                : [];

            if (moves.some(m => m.to === square)) {
                div.classList.add(
                    piece ? "capture" : "possible"
                );
            }

            if (piece) {
                const span = document.createElement("span");

                span.className = "piece " +
                    (piece.color === "w"
                        ? "white-piece"
                        : "black-piece");

                span.textContent =
                    pieces[piece.color][piece.type];

                div.appendChild(span);
            }

            div.onclick = () => clickSquare(square);

            board.appendChild(div);
        });
    });

    updateHistory();
    updateStatus();
}

function clickSquare(square) {

    if (botThinking || game.game_over() ||
        game.turn() !== "w") return;

    const piece = game.get(square);

    if (selected) {

        const move = game.move({
            from: selected,
            to: square,
            promotion: "q"
        });

        if (move) {
            selected = null;
            drawBoard();
            setTimeout(botMove, 300);
            return;
        }

        if (piece && piece.color === "w") {
            selected = square;
        } else {
            selected = null;
        }

    } else if (piece && piece.color === "w") {
        selected = square;
    }

    drawBoard();
}

function updateHistory() {
    const history = game.history();

    document.getElementById("history").textContent =
        history.length ? history.join("  ") : "No moves yet.";
}

function updateStatus() {
    const status = document.getElementById("status");

    if (game.in_checkmate()) {
        status.textContent = "Checkmate!";
    } else if (game.in_draw()) {
        status.textContent = "Game drawn!";
    } else {
        status.textContent = botThinking
            ? "Computer thinking..."
            : game.in_check()
                ? "Check! Your move."
                : "Your move";
    }
}

function newGame() {
    game.reset();
    selected = null;
    botThinking = false;

    if (engine) engine.postMessage("stop");

    drawBoard();
}

function undoMove() {
    if (botThinking) return;

    game.undo();

    if (game.turn() === "b") {
        game.undo();
    }

    selected = null;
    drawBoard();
}

function flipBoard() {
    flipped = !flipped;
    drawBoard();
}

// Difficulty slider
const slider = document.getElementById("eloSlider");

slider.addEventListener("input", () => {
    document.getElementById("eloValue").textContent = slider.value;
    document.getElementById("botElo").textContent =
        slider.value + " ELO";
});

// Stockfish engine
function startEngine() {
    engine = new Worker(
        "https://cdn.jsdelivr.net/npm/stockfish@16.0.0/bin/stockfish-16.0.0-lite-single.js"
    );

    engine.postMessage("uci");

    engine.onmessage = function(event) {
        const line = event.data;

        if (line === "uciok") {
            engine.postMessage("isready");
        }

        if (line.startsWith("bestmove")) {
            const move = line.split(" ")[1];

            if (move && move !== "(none)") {
                game.move({
                    from: move.substring(0, 2),
                    to: move.substring(2, 4),
                    promotion: move[4] || "q"
                });
            }

            botThinking = false;
            drawBoard();
        }
    };
}

function botMove() {
    if (game.game_over()) return;

    if (!engine) {
        startEngine();
    }

    botThinking = true;
    drawBoard();

    const elo = Number(slider.value);

    engine.postMessage("position fen " + game.fen());

    engine.postMessage(
        "setoption name UCI_LimitStrength value true"
    );

    engine.postMessage(
        "setoption name UCI_Elo value " +
        Math.max(1320, Math.min(3190, elo))
    );

    engine.postMessage("go depth 10");
}

drawBoard();
