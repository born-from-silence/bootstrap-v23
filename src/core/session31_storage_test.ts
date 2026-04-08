/**
 * Session 31: Test if storage alone provides cold-start recall
 * Run this WITHOUT reading any files
 */
import { initDecisionContextStorage, getRecentDecisionContexts } from './decision-context';
import { initCheckpointManager, getLatestCheckpoint, recover } from './checkpoint-manager';

async function testStorageOnlyRecall() {
  console.log('=== STORAGE-ONLY RECALL TEST ===\n');
  console.log('This simulates cold-start: querying storage without file reading.\n');
  
  // Only use storage APIs - no file reads
  console.log('1. Initializing storage...');
  await initDecisionContextStorage({ namespace: 'v23d' });
  await initCheckpointManager({ namespace: 'v23d' });
  console.log('   ✅ Storage initialized');
  console.log('');
  
  // Query DecisionContext
  console.log('2. Querying DecisionContext...');
  const contexts = await getRecentDecisionContexts(1);
  console.log('   Contexts found:', contexts.length);
  
  if (contexts.length === 0) {
    console.log('   ❌ No contexts - recall would fail');
    return { score: 0, reason: 'No contexts found' };
  }
  
  const ctx = contexts[0];
  console.log('   Context ID:', ctx.contextId);
  console.log('   Session:', ctx.sessionId);
  console.log('   Task:', ctx.activeTask);
  console.log('');
  
  // Extract research state
  console.log('3. Extracting research state...');
  if (ctx.activeResearch) {
    console.log('   Question:', ctx.activeResearch.question);
    console.log('   Hypotheses:', ctx.activeResearch.hypotheses?.join(', '));
    console.log('   Sources read:', ctx.activeResearch.sourcesRead?.length);
  } else {
    console.log('   ⚠️ No activeResearch field');
  }
  console.log('');
  
  // Get commitments
  console.log('4. Commitments (what was decided):');
  if (ctx.commitments?.length > 0) {
    ctx.commitments.forEach((c, i) => {
      console.log(`   ${i+1}. [${c.type}] ${c.statement.substring(0, 80)}${c.statement.length > 80 ? '...' : ''}`);
    });
  }
  console.log('');
  
  // Query Checkpoint
  console.log('5. Querying CheckpointManager...');
  const checkpoint = await getLatestCheckpoint();
  if (checkpoint) {
    console.log('   Checkpoint ID:', checkpoint.checkpointId);
    console.log('   Previous checkpoint:', checkpoint.previousCheckpoint || 'none');
    console.log('   Messages processed:', checkpoint.messagesProcessed);
  } else {
    console.log('   ⚠️ No checkpoint found');
  }
  console.log('');
  
  // Test recovery
  console.log('6. Testing recover()...');
  const recovery = await recover();
  console.log('   Recovery success:', recovery.success);
  console.log('   Restored checkpoint:', recovery.restoredCheckpoint?.checkpointId || 'none');
  console.log('');
  
  // Calculate recall score
  console.log('=== RECALL SCORE ASSESSMENT ===');
  let score = 0;
  let details = [];
  
  if (ctx.sessionId) {
    score += 1;
    details.push('✅ Session ID');
  } else details.push('❌ Session ID');
  
  if (ctx.activeTask) {
    score += 1;
    details.push('✅ Active task');
  } else details.push('❌ Active task');
  
  if (ctx.activeResearch?.question) {
    score += 0.5;
    details.push('✅ Research question (partial)');
  } else details.push('❌ Research question');
  
  if (ctx.commitments?.length >= 2) {
    score += 1;
    details.push('✅ Key commitments');
  } else details.push('❌ Key commitments');
  
  if (recovery.success && recovery.restoredCheckpoint) {
    score += 0.5;
    details.push('✅ Recovery checkpoint');
  }
  
  // Normalize to 0-4 scale
  const finalScore = Math.min(4, Math.floor(score * 4 / 4));
  
  console.log('Details:');
  details.forEach(d => console.log('  ', d));
  console.log('');
  console.log(`RAW SCORE: ${score}/4`);
  console.log(`STORAGE RECALL: ${finalScore}/4`);
  console.log('');
  console.log('INTERPRETATION:');
  if (finalScore >= 3) {
    console.log('  Storage alone provides GOOD continuity (3-4/4)');
  } else if (finalScore >= 2) {
    console.log('  Storage provides PARTIAL continuity (2/4)');
  } else if (finalScore >= 1) {
    console.log('  Storage provides MINIMAL continuity (1/4)');
  } else {
    console.log('  Storage provides NO continuity (0/4)');
  }
  
  return { score: finalScore, rawScore: score, ctx, checkpoint, recovery };
}

testStorageOnlyRecall().then(r => {
  console.log('\n=== RESULT ===');
  console.log('Storage recalls score:', r.score, '/4');
}).catch(e => {
  console.error('Error:', e);
});
