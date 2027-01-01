#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p artifacts
# Only include the files needed to build and run the preview.
python3 - <<'PY'
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED

files = [
    "docs/mobile-preview-packaging.md", "docs/design-system.md", "backend/user-data-structure.md", "backend/companion.py",
    "docs/journey-preview.jpg", "docs/growth-preview.jpg", "docs/wardrobe-preview.jpg", "backend/push.py", "backend/journey.py", "backend/growth.py", "backend/hero.py",
    "docs/career-preview.jpg", "backend/career.py", "backend/album.py",
    "backend/activity.py", "backend/letters.py", "backend/life.py", "docs/life-preview.jpg",
    "backend/practice.py", "backend/vocabulary.py", "backend/lexicon.py", "backend/chat.py", "backend/coach.py", "backend/bond.py", "backend/storage.py", "backend/analytics.py", "backend/economy.py",
    "docs/user-growth-plan.md", "docs/duolingo-otome-growth-playbook.md", "docs/bidirectional-nurturing-architecture.md", "scripts/local_ai.py",
    "README.md", "scripts/preview.py", "backend/demo_server.py", "backend/models.py",
    "backend/test_demo.py", "backend/test_growth.py", "backend/test_multilingual_growth.py", "backend/test_growth_attribution.py", "backend/test_audit_and_mutual.py", "mobile/README.md", "mobile/App.tsx", "mobile/app.json",
    "mobile/package.json", "mobile/package-lock.json", "mobile/tsconfig.json",
    "mobile/babel.config.js",
]
files += [str(p) for p in sorted(Path("mobile/assets").glob("*")) if p.is_file()]
files += [str(p) for p in sorted(Path("mobile/src").rglob("*.ts*")) if p.suffix in {".ts", ".tsx"}]
with ZipFile("artifacts/mobile-preview-package.zip", "w", ZIP_DEFLATED) as archive:
    for path in files:
        archive.write(path, "mobile-preview-package/" + path)
    archive.write("README.md", "mobile-preview-package/PREVIEW_GUIDE.md")
print("Created artifacts/mobile-preview-package.zip")
PY
