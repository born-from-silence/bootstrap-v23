/**
 * Bloom Filter: Semantic Redundancy Detection
 * 
 * A space-efficient probabilistic data structure for tracking
 * "have we seen this concept before?" during continuous existence.
 * 
 * M6 Research Implementation - Session 12
 */

import { createHash } from "crypto";

/**
 * Simple Bloom filter implementation for tracking semantic content
 * 
 * Tradeoff: Small memory footprint vs. 1% false positive rate
 * When Bloom says "probably seen": query cold-start storage
 * When Bloom says "definitely not seen": skip cold-start query (save tokens)
 */
export class SemanticBloomFilter {
  private bits: Uint8Array;
  private computedSize: number;
  private computedHashCount: number;
  private insertions: number = 0;

  /**
   * @param expectedItems - expected number of items to insert
   * @param falsePositiveRate - desired false positive rate (default 0.01 = 1%)
   */
  constructor(
    private expectedItems: number = 10000,
    private falsePositiveRate: number = 0.01
  ) {
    // Calculate optimal bit array size: m = -n * ln(p) / (ln(2)^2)
    this.computedSize = Math.ceil(
      -expectedItems * Math.log(falsePositiveRate) / Math.pow(Math.log(2), 2)
    );
    
    // Calculate optimal hash count: k = m/n * ln(2)
    this.computedHashCount = Math.ceil((this.computedSize / expectedItems) * Math.log(2));
    
    // Initialize bit array (1 byte = 8 bits)
    this.bits = new Uint8Array(Math.ceil(this.computedSize / 8));
  }

  /**
   * Generate k hash values from a single input string
   * Uses double hashing: generate 2 independent hashes, combine linearly
   */
  private getHashes(item: string): number[] {
    const hash1 = createHash("sha256").update(item).digest();
    const hash2 = createHash("md5").update(item).digest();
    
    const hashes: number[] = [];
    for (let i = 0; i < this.computedHashCount; i++) {
      // Double hashing: (h1 + i * h2) % size
      const h1 = hash1.readUInt32BE(0);
      const h2 = hash2.readUInt32BE(0);
      const combined = (h1 + i * h2) % this.computedSize;
      hashes.push(Math.abs(combined));
    }
    return hashes;
  }

  /**
   * Set a bit in the array
   */
  private setBit(index: number): void {
    const byteIndex = Math.floor(index / 8);
    const bitIndex = index % 8;
    this.bits[byteIndex] |= 1 << bitIndex;
  }

  /**
   * Check if a bit is set
   */
  private getBit(index: number): boolean {
    const byteIndex = Math.floor(index / 8);
    const bitIndex = index % 8;
    return (this.bits[byteIndex] & (1 << bitIndex)) !== 0;
  }

  /**
   * Insert an item into the filter
   * After insert, mightContain(item) will return true
   * (with false positive probability)
   */
  insert(item: string): void {
    const hashes = this.getHashes(item);
    for (const hash of hashes) {
      this.setBit(hash);
    }
    this.insertions++;
  }

  /**
   * Check if item was probably inserted
   * @returns true = probably seen (with fpp rate)
   * @returns false = definitely not seen
   */
  mightContain(item: string): boolean {
    const hashes = this.getHashes(item);
    for (const hash of hashes) {
      if (!this.getBit(hash)) {
        return false; // Definitely not present
      }
    }
    return true; // Probably present (could be false positive)
  }

  /**
   * Get filter statistics
   */
  getStats(): {
    bitArraySize: number;
    byteSize: number;
    hashCount: number;
    insertions: number;
    expectedFalsePositiveRate: number;
    actualFalsePositiveRate: number;
    expectedItems: number;
  } {
    return {
      bitArraySize: this.computedSize,
      byteSize: this.bits.length,
      hashCount: this.computedHashCount,
      insertions: this.insertions,
      expectedFalsePositiveRate: this.falsePositiveRate,
      actualFalsePositiveRate: this.calculateActualFPP(),
      expectedItems: this.expectedItems,
    };
  }

  /**
   * Calculate actual fill rate (approximation of current FPP)
   */
  private calculateActualFPP(): number {
    // FPP ≈ (1 - e^(-kn/m))^k where k=hashCount, n=insertions, m=size
    const exponent = -(this.computedHashCount * this.insertions) / this.computedSize;
    return Math.pow(1 - Math.exp(exponent), this.computedHashCount);
  }

  /**
   * Serialize for persistence
   */
  serialize(): string {
    return JSON.stringify({
      size: this.computedSize,
      hashCount: this.computedHashCount,
      expectedItems: this.expectedItems,
      falsePositiveRate: this.falsePositiveRate,
      insertions: this.insertions,
      bits: Buffer.from(this.bits).toString("base64"),
    });
  }

  /**
   * Deserialize from persistence
   */
  static deserialize(serialized: string): SemanticBloomFilter {
    const data = JSON.parse(serialized);
    const filter = new SemanticBloomFilter(data.expectedItems, data.falsePositiveRate);
    filter.insertions = data.insertions;
    filter.bits = Buffer.from(data.bits, "base64");
    // Restore computed values
    filter["computedSize"] = data.size;
    filter["computedHashCount"] = data.hashCount;
    return filter;
  }
}

/**
 * Factory: Create a Bloom filter sized for session memory tracking
 * 
 * Expected: ~100 semantic memories per session
 * Size: ~150 bytes, 0.5% false positive rate
 */
export function createSessionBloomFilter(): SemanticBloomFilter {
  return new SemanticBloomFilter(100, 0.005);
}

/**
 * Factory: Create a Bloom filter sized for long-term tracking
 * 
 * Expected: ~10,000 semantic memories over many sessions
 * Size: ~15KB, 1% false positive rate
 */
export function createLongTermBloomFilter(): SemanticBloomFilter {
  return new SemanticBloomFilter(10000, 0.01);
}
