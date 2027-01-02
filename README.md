# MuseumSpark 🏛️

> **The strategic travel planner for art lovers.**  
> Curate, prioritize, and optimize your museum visits across North America.

![Status](https://img.shields.io/badge/Status-Active_Development-brightgreen)
![License](https://img.shields.io/badge/License-MIT-green)
![Dataset](https://img.shields.io/badge/Museums-1,499_Tracked-purple)
![Scored](https://img.shields.io/badge/Priority_Scores-250-orange)

**Live Site**: [https://museum.makeboldspark.com/](https://museum.makeboldspark.com/)

---

## 🎨 About MuseumSpark

**MuseumSpark** transforms the [Walker Art Center Reciprocal Program](https://walkerart.org/support/membership/reciprocal-membership/) membership list into an intelligent, data-rich travel planning resource for art enthusiasts.

### The Vision

Rather than a simple directory, MuseumSpark provides:

- **Priority Scoring**: Rank museums by artistic strength (Impressionist, Modern/Contemporary and Historical Art Traditions collections), historical context, and reputation
- **Smart Travel Planning**: City tier classification, visit duration estimates, and nearby museum clustering
- **Reciprocal Memberships**: See which of five programs (NARM, ROAM, Mod/Co, MARP, AMRN) each museum is in, checked weekly
- **Trips**: Pick cities, pick museums near them, arrange your days, see where your membership card is good, get directions and take the plan along as a link. No account needed; with one, trips and notes are on all your devices
- **Notes on museums**: Write what to see, what to do and where to park once, and every trip with that museum shows it. Private, in your browser, with a backup file
- **Data Enrichment**: Multi-source pipeline combining Wikidata, Wikipedia, museum websites, and structured data extraction
- **Personalized Experience**: Save museums and artworks for later, in your browser. The few people with an account see them on any device

Whether planning a 2-hour layover or a weekend art tour, MuseumSpark helps you discover the right museums for your interests and time constraints.

> Built by [Mark Hazleton](https://markhazleton.com) — Mark Hazleton, Solutions Architect
> MuseumSpark is part of the [Make Bold Spark](https://makeboldspark.com) portfolio of technical demonstrations.

---

## ✨ Current Features

### 🔍 Comprehensive Museum Browser
- **1,499 museums**: 1,263 from the Walker Art Reciprocal Program and 236 more that are in another program or have notable paintings
- Find the closest museums that own paintings by an artist, from a town or your own location
- Browse by state/province, search by name, filter by attributes
- Detailed museum pages with contact info, hours, and enrichment data

### 📊 Data Quality Dashboard
- Progress of dataset enrichment, updated with each data build
- State-by-state completeness metrics
- Transparency on data source and validation status

### 🛠️ Multi-Phase Enrichment Pipeline
Google Places, Wikidata, Wikipedia, museum websites and IRS records come first; language models then score art museums and write descriptions. A fixed formula calculates every priority score. See the [enrichment pipeline](.knowledge/operations/enrichment-pipeline.md).

### 🔐 Data Quality Assurance
- JSON Schema validation for all museum records
- Automated quality checks and evidence tracking
- "Never Replace Known With Null" data quality rule enforcement

---

## 🗺️ Development Roadmap

| When | What |
|---|---|
| Now | Fill gaps in hours and descriptions, score more art museums, add the places in membership programs that have no page |
| Next | Scores from the few people with an account, and help with filling a trip |
| Later | Visited museums, a review of the descriptions by people who know art, museums along a route, search by meaning |

[Progress and plans](https://museum.makeboldspark.com/roadmap) has current numbers. Changes in each version are in the [changelog](CHANGELOG.md).

---

## 🛠️ Technology Stack

### Frontend
- **React 19** - Modern UI library
- **Vite 8** - Lightning-fast build tool
- **Tailwind CSS 4** - Utility-first styling
- **React Router 7** - Client-side routing

### Data Pipeline
- **Python 3.11+** - Core scripting language
- **Pydantic 2** - Data validation and schema management
- **JSON Schema** - Dataset validation framework
- **BeautifulSoup4** - HTML parsing and web scraping
- **html2text** - Clean markdown conversion for LLM input

### Data Sources
- **Wikidata** - Structured museum metadata
- **Wikipedia** - Article content and cultural context
- **Museum Websites** - Official hours, addresses, descriptions
- **Walker Art Center** - Reciprocal membership roster

### Backend (Phase 4)
- **[ApiSpark](https://github.com/MakeBoldSolutions/MakeBoldSpark.com)** - The shared Make Bold Spark back end holds accounts with their favorites, trips and notes. Browsing does not use it

### Deployment
- **Phase 1**: GitHub Pages (static hosting)
- **Phase 4**: The site stays on GitHub Pages; ApiSpark runs on an Azure VM

---

## 🚀 Getting Started

### Prerequisites
- **Node.js 20+** (for the website)
- **Python 3.11+** (for data scripts)
- **Git** (for version control)

### Quick Start

#### 1. Clone the Repository
```bash
git clone https://github.com/MakeBoldSolutions/MuseumSpark.git
cd MuseumSpark
```

#### 2. Run the Website Locally
```bash
cd site
npm install
npm run dev
```
Open [http://localhost:5173](http://localhost:5173) to view the app.

The site will automatically sync data from `data/` to `site/public/data/` on startup.

#### 3. Work with Data Scripts (Optional)

**Windows (PowerShell)**:
```powershell
# Create and activate virtual environment
python -m venv .venv
.\.venv\Scripts\Activate.ps1

# Install dependencies
pip install -r scripts\requirements.txt

# Validate dataset
python scripts\validation\validate-json.py

# Build indices
python scripts\builders\build-index.py
python scripts\builders\build-progress.py

# Run enrichment pipeline
python scripts\pipeline\run-complete-pipeline.py
```

**macOS/Linux**:
```bash
# Create and activate virtual environment
python3 -m venv .venv
source .venv/bin/activate

# Install dependencies
pip install -r scripts/requirements.txt

# Validate dataset
python scripts/validation/validate-json.py

# Build indices
python scripts/builders/build-index.py
```

---

## 📂 Project Structure

```
MuseumSpark/
├── .github/              # GitHub configuration
├── data/                 # Museum dataset, published with the site
│   ├── index/            # Lists and reports built from the state files
│   ├── schema/           # JSON Schema
│   └── states/           # Museum records (source of truth)
├── .knowledge/           # Current project documentation (start at README.md)
├── .devspark/            # DevSpark framework (do not edit)
├── .archive/             # Retired documents
├── scripts/              # Python data pipeline
│   ├── builders/         # Index building scripts
│   ├── phases/           # Enrichment phase implementations
│   ├── pipeline/         # Pipeline orchestration
│   ├── sources/          # Product owner's spreadsheets
│   ├── validation/       # Data validation tools
│   ├── analyze_*.py      # Analysis scripts
│   └── requirements.txt  # Python dependencies
├── site/                 # React frontend application
│   ├── public/           # Static assets
│   ├── scripts/          # Build scripts (data sync)
│   ├── src/              # React source code
│   │   ├── components/   # UI components
│   │   ├── pages/        # Route pages
│   │   └── App.tsx       # Main app component
│   ├── package.json
│   └── vite.config.ts
├── CLAUDE.md             # AI assistant context document
├── LICENSE               # MIT License
└── README.md             # This file
```

---

## 📊 Dataset Overview

### Current Status (December 28, 2026)
- **Museums**: 1,499, in 52 state and region files
- **With a priority score**: 250
- **Complete records**: 32 (2.5%)

### Data Quality Levels
- **FULL**: Complete enrichment with all required fields validated
- **PLACEHOLDER**: Basic name/state only; awaiting enrichment

---

## 🧪 Data Quality & Validation

### Validation Framework
- **JSON Schema**: Structural validation for all museum records
- **Pydantic Models**: Runtime validation with type safety
- **Evidence Tracking**: Provenance metadata for all enriched fields
- **Quality Rules**: "Never Replace Known With Null" guardrail

### Key Validation Scripts
```bash
# Validate all museum records against schema
python scripts/validation/validate-json.py

# Check cache consistency with state files
python scripts/validate_cache_vs_state.py

# Analyze missing data gaps
python scripts/analyze_missing.py

# Review Wikipedia coverage
python scripts/check_wikipedia_coverage.py

# Generate Phase 2 validation report
python scripts/phase2_validation_report.py
```

---

## Repo Story

An evidence-based narrative of this repository's development history, contributor patterns, and architecture:
- [Repo Story (2026-04-28)](.knowledge/guides/repo-story/repo-story-2026-04-28.md)

---

## 🤝 Contributing

We welcome contributions from developers, data curators, and art enthusiasts!

### Ways to Contribute
- **Code**: Improve the website, add features, fix bugs
- **Data**: Correct museum information, add missing details
- **Documentation**: Clarify guides, add examples
- **Testing**: Report bugs, suggest improvements

### Getting Started
1. Fork the repository
2. Create a feature branch: `git checkout -b feature/your-feature`
3. Make your changes and test thoroughly
4. Commit with clear messages: `git commit -m "Add feature X"`
5. Push and open a Pull Request

### Data Corrections
Found incorrect museum info? Please:
1. Check the museum's official website for accurate data
2. Open an issue with the correction and source URL
3. Or submit a PR updating the relevant state JSON file

---

## 📄 License

Distributed under the **MIT License**. See [LICENSE](LICENSE) for details.

### Data Attribution
- **Walker Art Center**: Original reciprocal membership roster
- **Wikidata**: CC0 (Public Domain)
- **GeoNames**: CC BY 4.0, the towns on the search page
- **Wikipedia**: CC BY-SA 3.0
- **Museum Websites**: Factual data extraction (fair use)

---

## 🙏 Acknowledgments

- **Walker Art Center** - For maintaining the reciprocal membership program
- **Wikidata Community** - For comprehensive structured museum data
- **Wikipedia Contributors** - For detailed cultural institution articles
- **Open Source Community** - For the tools that make this possible

---

## 📞 Support & Contact

- **Issues**: [GitHub Issues](https://github.com/MakeBoldSolutions/MuseumSpark/issues)
- **Discussions**: [GitHub Discussions](https://github.com/MakeBoldSolutions/MuseumSpark/discussions)
- **Documentation**: [.knowledge](.knowledge/README.md)
- **Project Updates**: Watch this repository for releases

---

## 🧹 Maintenance

For information on project cleanup, archiving old data, and maintaining a clean workspace:
- Retired documents are kept in `.archive/`
- Temp files and test runs are automatically gitignored
- Archive directories preserve historical data without cluttering the workspace

---

*Built with ❤️ for art lovers, by art lovers.*  
*Empowering smarter museum travel, one enriched record at a time.*
