# AETHERIA — Hyper-Personalized AI Entertainment Engine

> **Next-Gen Personal Cinema, Interactive Web-Series & Playable Video Game Synthesis Engine**
> Every single viewer gets a **100% unique** universe generated in real time from their live **Mood Matrix**, **6-Axis Taste DNA**, and **Cross-Media History**.

**Live Demo:** [https://xity4uu-a11y.github.io/aetheria-ai-entertainment-engine/](https://xity4uu-a11y.github.io/aetheria-ai-entertainment-engine/)

---

## What Makes AETHERIA Unique

1. **100% Unique Per Individual User (`DNA Fingerprint`)**
   - Every Movie, Web-Series, and Playable Game is minted with a unique cryptographic DNA fingerprint (e.g., `AETH-CINE-NOIR-8F4A-2B91`) seeded from the user's Taste DNA, live Mood Matrix, Watch/Play History, and custom prompt.
   - Switch between built-in profiles (**Aarav**, **Zoya**, **Kabir**) or **create your own personal profile** to immediately see completely distinct catalogs, visual palettes, soundtracks, and recurring cast.

2. **Real-Time Interactive Cinema & Web-Series Theater**
   - **60fps 2.39:1 Anamorphic Procedural Cinema Canvas**: Live animated procedural environments across 6 worlds (*Neon Metropolis, Cosmic Void, Noir Rain, Solar Canyon, Abyssal Ocean, Cyber Sanctum*) with camera push-ins, tension tremor, atmospheric particles, and reactive character presence.
   - **Real-Time Branching & Live Director Override**: Choose dramatic story branches OR type any custom twist mid-movie (*"Reveal the informant is my future self"*) and slide live Tension/Surrealism dials to mutate the very next scene on the fly.
   - **Multi-Episode AI Web-Series Continuity**: Full 4-episode adaptive seasons featuring live **Cast Trust Meters** and dynamic **"Previously On..."** recaps synthesized directly from the decisions you made in previous episodes.

3. **Real-Time Playable Procedural Video Game Engine (60fps HTML5 Canvas)**
   - Compiles instant, genuinely playable video games tailored to your mood and history across **3 distinct playable archetypes**:
     - **Kinetic Vector Arena**: Twin-stick / Auto-Aim action, Phase-Dash (`Space`), Nova Overdrive (`E`), roguelite mid-run narrative upgrades, and a personalized **Nemesis Boss**.
     - **Cyber-Noir Shadow Heist**: Top-down stealth infiltration with patrolling AI sentinel vision cones, Optical Cloak/EMP (`Space`), 4 Neural Data Cores to decrypt, and Extraction Portal.
     - **Starlight Cosmic Drift**: Inertial space flight collecting luminous Star-Shards, shattering Dark-Matter Rifts, and battling a Constellation Guardian.
   - **Cross-Media Continuity**: Playstyles, defeated rivals, and movie allies persist in SQLite and dynamically cameo across future movies, web-series, and games.

4. **Adaptive Web Audio Film Score & AI Voice Narration**
   - 100% browser-native Web Audio API polyphonic soundtrack synthesizer that dynamically shifts musical scale (*Dorian, Phrygian, Lydian, Aeolian, Pentatonic*), tempo, and heartbeat intensity in real time.
   - Optional Web Speech API voice narration tuned per character pitch & cadence.

5. **Zero-Key Instant Mode + Optional Live Gemini / OpenAI Upgrade**
   - Runs **100% out-of-the-box with zero API keys** using AETHERIA's built-in Neural Synthesis Engine.
   - Open **Settings** (or configure `.env`) to optionally attach a **Google Gemini** or **OpenAI** API key for live frontier LLM script & director-twist synthesis.

---

## Architecture

- **Frontend**: React 19 + TypeScript + Vite + Tailwind CSS v4 + HTML5 Canvas (Cinema & 60fps Game Engines) + Web Audio API + Web Speech API
- **Backend**: Node.js 24 + Express + Built-in `node:sqlite` (`data/aetheria.db`) + Optional Gemini/OpenAI JSON LLM Adapter

---

## Quick Start

```bash
# 1. Install dependencies
npm install

# 2. Run full-stack development mode (API on :4040 + Vite UI on :5173)
npm run dev

# Or build & run production bundle on http://localhost:4040
npm run build
npm start
```

Open **http://localhost:5173** (dev) or **http://localhost:4040** (production).
