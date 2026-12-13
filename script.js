
const chess = new Chess();

let selectedSquare = null;
let legalMoves = [];
let playerColor = "w";
let computerThinking = false;
let selectedElo = 1000;

const boardElement = document.getElementById("chessboard");
const eloRange = document.getElementById("elo-range");
const eloValue = document.getElementById("elo-value");
const selectedName = document.getElementById("selected-name");
const levelTag = document.getElementById("level-tag");
const turnLabel = document.getElementById("turn-label");
const gameMessage = document.getElementById("game-message");

const pieceSymbols = {
  wk: "♔", wq: "♕", wr: "♖", wb: "♗", wn: "♘", wp: "♙",
  bk: "♚", bq: "♛", br: "♜", bb: "♝", bn: "♞", bp: "♟"
};

const levels = [
  { min: 100, max: 500, name: "Beginner" },
  { min: 600, max: 1000, name: "Easy" },
  { min: 1100, max: 1500, name: "Intermediate" },
  { min: 1600, max: 2000, name: "Advanced" },
  { min: 2100, max: 2600, name: "Expert" },
  { min: 2700, max: 3200, name: "Master" }
];

function getLevel(elo) {
  return levels.find(level => elo >= level.min && elo <= level.max)
    || levels[0];
}

function updateLevel() {
  const level = getLevel(selectedElo);

  eloValue.textContent = selectedElo;
  selectedName.textContent = level.name;
  levelTag.textContent = level.name;

  document.querySelectorAll(".quick-levels button").forEach(button => {
    button.classList.toggle(
      "active",
      Number(button.dataset.elo) === selectedElo
    );
  });

  document.querySelectorAll(".level-card").forEach(card => {
    card.classList.toggle(
      "active",
      Number(card.dataset.elo) === selectedElo
    );
  });
}

function setElo(value) {
  selectedElo = Math.max(100, Math.min(3200, Number(value)));
  if (eloRange) eloRange.value = selectedElo;
  updateLevel();
}

function renderBoard() {
  if (!boardElement) return;

  boardElement.innerHTML = "";

  const board = chess.board();

  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const square = document.createElement("div");
      const file = "abcdefgh"[col];
      const rank = 8 - row;
      const squareName = file + rank;

      square.className = `square ${(row + col) % 2 === 0 ? "light" : "dark"}`;
      square.dataset.square = squareName;

      const piece = board[row][col];

      if (piece) {
        const symbol = pieceSymbols[piece.color + piece.type];
        const pieceElement = document.createElement("span");
        pieceElement.className = "chess-piece";
        pieceElement.textContent = symbol;

        // White and black pieces remain visually distinct.
        pieceElement.style.color = piece.color === "w" ? "#ffffff" : "#17121f";
        pieceElement.style.textShadow = piece.color === "w"
          ? "0 2px 3px #40304f"
          : "0 2px 3px #c9b5df";

        square.appendChild(pieceElement);
      }

      if (selectedSquare === squareName) {
        square.classList.add("selected");
      }

      if (legalMoves.some(move => move.to === squareName)) {
        square.classList.add("legal");
      }

      square.addEventListener("click", () => handleSquareClick(squareName));
      boardElement.appendChild(square);
    }
  }

  updateTurn();
}

function updateTurn() {
  if (!turnLabel) return;

  if (chess.game_over()) {
    if (chess.in_checkmate()) {
      turnLabel.textContent = chess.turn() === "b"
        ? "You won!"
        : "Computer won!";
      gameMessage.textContent = "Checkmate! Start a new game to play again.";
    } else {
      turnLabel.textContent = "Game drawn";
      gameMessage.textContent = "The game ended in a draw.";
    }
    return;
  }

  turnLabel.textContent = chess.turn() === "w"
    ? "Your turn"
    : "Computer's turn";

  if (chess.in_check()) {
    gameMessage.textContent = "Check!";
  } else if (!computerThinking) {
    gameMessage.textContent = "Choose a piece and make your move.";
  }
}

function handleSquareClick(square) {
  if (chess.game_over() || computerThinking || chess.turn() !== playerColor) {
    return;
  }

  const piece = chess.get(square);

  if (selectedSquare) {
    const move = chess.move({
      from: selectedSquare,
      to: square,
      promotion: "q"
    });

    if (move) {
      selectedSquare = null;
      legalMoves = [];
      renderBoard();

      if (!chess.game_over()) {
        computerThinking = true;
        updateTurn();
        window.setTimeout(computerMove, 450);
      }
      return;
    }
  }

  if (piece && piece.color === playerColor) {
    selectedSquare = square;
    legalMoves = chess.moves({ square, verbose: true });
  } else {
    selectedSquare = null;
    legalMoves = [];
  }

  renderBoard();
}

// This is a basic demo opponent, not a genuine rated chess engine.
function computerMove() {
  if (chess.game_over()) {
    computerThinking = false;
    updateTurn();
    return;
  }

  const moves = chess.moves({ verbose: true });

  if (!moves.length) {
    computerThinking = false;
    updateTurn();
    return;
  }

  const move = chooseComputerMove(moves);

  chess.move({
    from: move.from,
    to: move.to,
    promotion: "q"
  });

  computerThinking = false;
  renderBoard();
}

function chooseComputerMove(moves) {
  // Higher demo levels prefer captures and checks more often.
  const strength = (selectedElo - 100) / 3100;

  const scoredMoves = moves.map(move => {
    let score = Math.random() * (1.2 - strength);

    if (move.captured) {
      score += strength * 2;
    }

    if (move.san.includes("+")) {
      score += strength * 1.5;
    }

    if (move.san.includes("#")) {
      score += 100;
    }

    return { move, score };
  });

  scoredMoves.sort((a, b) => b.score - a.score);

  const choiceCount = Math.max(
    1,
    Math.ceil(scoredMoves.length * (1 - strength * 0.85))
  );

  return scoredMoves[Math.floor(Math.random() * choiceCount)].move;
}

function newGame() {
  chess.reset();
  selectedSquare = null;
  legalMoves = [];
  computerThinking = false;
  renderBoard();
  gameMessage.textContent = "New game started. Your move!";
}

function undoMove() {
  if (computerThinking) return;

  chess.undo();

  // Undo the computer's last move too, if present.
  if (chess.turn() === "w") {
    chess.undo();
  }

  selectedSquare = null;
  legalMoves = [];
  renderBoard();
  gameMessage.textContent = "Last move undone.";
}

// Slider
if (eloRange) {
  eloRange.addEventListener("input", event => {
    setElo(event.target.value);
  });
}

// Quick difficulty buttons
document.querySelectorAll(".quick-levels button").forEach(button => {
  button.addEventListener("click", () => {
    setElo(button.dataset.elo);
  });
});

// Difficulty cards
document.querySelectorAll(".level-card").forEach(card => {
  card.addEventListener("click", () => {
    if (card.dataset.elo) {
      setElo(card.dataset.elo);
      document.getElementById("game").scrollIntoView({
        behavior: "smooth"
      });
    }
  });
});

// Game controls
document.getElementById("new-game-btn")?.addEventListener("click", newGame);
document.getElementById("reset-btn")?.addEventListener("click", newGame);
document.getElementById("undo-btn")?.addEventListener("click", undoMove);

// Hero buttons
document.getElementById("play-now-btn")?.addEventListener("click", () => {
  document.getElementById("game").scrollIntoView({ behavior: "smooth" });
});

// Start
setElo(1000);
renderBoard();
