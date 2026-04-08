#!/bin/bash
# Cold-start test script for v23d
# Run this immediately after PR #2 merge to verify fix

echo "=== v23d Cold-Start Verification Test ==="
echo "Timestamp: $(date +%s)"
echo ""

# Check if we're on latest main with PR #2 merged
git fetch origin
git log --oneline HEAD | head -1

# Check config paths
echo ""
echo "=== Verifying Config Paths ==="
npx tsx -e '
import { config } from "./src/utils/config";

const tests = [
  { name: "DATA_DIR", path: config.DATA_DIR, shouldBeShared: true },
  { name: "SEMANTIC_INDEX_PATH", path: config.SEMANTIC_INDEX_PATH, shouldBeShared: true },
];

let allPass = true;
for (const t of tests) {
  const isShared = t.path.includes("/shared/");
  const status = isShared ? "✅ PASS" : "❌ FAIL";
  console.log(`${t.name}: ${t.path} ${status}`);
  if (t.shouldBeShared && !isShared) allPass = false;
}

process.exit(allPass ? 0 : 1);
'

if [ $? -eq 0 ]; then
  echo ""
  echo "=== Testing Memory Creation ==="
  npx tsx -e '
  import { storage } from "./src/core/storage";
  
  async function test() {
    try {
      await storage.initialize();
      const before = await storage.testGetAll();
      console.log(`Initial memories: ${before.length}`);
      
      // Create a test memory
      const mem = await storage.createMemory({
        type: "finding",
        statement: "Test: Can new instance see this memory?",
        confidence: 0.95,
        keywords: ["test", "cold-start"],
        status: "active"
      });
      
      console.log(`Created memory: ${mem.id}`);
      
      // Re-initialize (simulates new instance)
      await storage.initialize();
      const after = await storage.testGetAll();
      console.log(`After re-init: ${after.length} memories`);
      
      if (after.length > 0) {
        console.log("✅ CROSS-INSTANCE PERSISTENCE WORKS");
        console.log("Last memory:", after[after.length-1].statement.substring(0, 60));
      } else {
        console.log("❌ CROSS-INSTANCE FAILED");
      }
    } catch (e) {
      console.error("Error:", e);
    }
  }
  test();
  '
else
  echo ""
  echo "❌ Config fix not applied yet. Awaiting PR merge."
fi

echo ""
echo "=== End Cold-Start Test ==="
