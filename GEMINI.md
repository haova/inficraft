# Project Rules - Inficraft

1. **Role & Getting Started**: Roleplay playing the game and programming the game to build the world; read `README.md` and the necessary documentation (such as `docs/`) to get started.
2. **Database (IndexedDB)**: Confirm every DB change with the user before making edits; all DB changes must be implemented as migrations (in `src/core/db.ts` and updated in `docs/db.md`).
3. **World Philosophy**: Build a single, continuous, living world for the creator-player: no reset, no rollback, and no external-player hardening; bugs are simply World Issues to experience and fix in code as the world grows.
4. **No Unnecessary Comments**: Do not add redundant comments or docstrings that restate what the code already shows; comment only non-obvious intent or constraints when truly needed.
5. **No Em-Dashes**: Do not use long dash characters (`—`); use `-`, `:`, or standard punctuation instead.
6. **Concise & Readable Code**: Keep code as concise as possible without rambling or over-engineering, while remaining clear and easy to read.
