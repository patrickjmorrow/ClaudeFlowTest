/**
 * Performance Benchmark Suite
 * Tests various components for performance regressions
 */

const { performance } = require('perf_hooks');
const fs = require('fs').promises;
const path = require('path');

// Mock dependencies for testing
const mockAzureServices = require('../shared/mocks/azure');
const mockOpenAIClient = require('../shared/mocks/openai');

class PerformanceBenchmark {
  constructor() {
    this.results = [];
    this.config = {
      iterations: 100,
      warmupRounds: 10,
      timeoutMs: 30000
    };
  }

  /**
   * Run a performance benchmark
   */
  async benchmark(name, testFunction, options = {}) {
    const iterations = options.iterations || this.config.iterations;
    const warmupRounds = options.warmupRounds || this.config.warmupRounds;
    
    console.log(`\nRunning benchmark: ${name}`);
    console.log(`Iterations: ${iterations}, Warmup: ${warmupRounds}`);

    // Warmup rounds
    for (let i = 0; i < warmupRounds; i++) {
      await testFunction();
    }

    // Force garbage collection if available
    if (global.gc) {
      global.gc();
    }

    // Actual benchmark runs
    const times = [];
    const memoryUsage = [];

    for (let i = 0; i < iterations; i++) {
      const startMemory = process.memoryUsage();
      const startTime = performance.now();
      
      try {
        await testFunction();
      } catch (error) {
        console.error(`Error in benchmark ${name}, iteration ${i}:`, error);
        continue;
      }

      const endTime = performance.now();
      const endMemory = process.memoryUsage();
      
      times.push(endTime - startTime);
      memoryUsage.push({
        heapDelta: endMemory.heapUsed - startMemory.heapUsed,
        externalDelta: endMemory.external - startMemory.external
      });

      // Progress indicator
      if ((i + 1) % 10 === 0) {
        process.stdout.write(`\rProgress: ${i + 1}/${iterations}`);
      }
    }

    console.log('\rBenchmark completed!');

    // Calculate statistics
    const stats = this.calculateStatistics(times, memoryUsage);
    stats.name = name;
    
    this.results.push(stats);
    this.printResults(stats);
    
    return stats;
  }

  /**
   * Calculate performance statistics
   */
  calculateStatistics(times, memoryUsage) {
    times.sort((a, b) => a - b);
    const heapDeltas = memoryUsage.map(m => m.heapDelta).sort((a, b) => a - b);

    return {
      count: times.length,
      min: Math.min(...times),
      max: Math.max(...times),
      mean: times.reduce((a, b) => a + b, 0) / times.length,
      median: times[Math.floor(times.length / 2)],
      p95: times[Math.floor(times.length * 0.95)],
      p99: times[Math.floor(times.length * 0.99)],
      stdDev: this.standardDeviation(times),
      memory: {
        meanHeapDelta: heapDeltas.reduce((a, b) => a + b, 0) / heapDeltas.length,
        maxHeapDelta: Math.max(...heapDeltas),
        minHeapDelta: Math.min(...heapDeltas)
      }
    };
  }

  /**
   * Calculate standard deviation
   */
  standardDeviation(values) {
    const mean = values.reduce((a, b) => a + b, 0) / values.length;
    const variance = values.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / values.length;
    return Math.sqrt(variance);
  }

  /**
   * Print benchmark results
   */
  printResults(stats) {
    console.log(`
📊 Results for "${stats.name}":
  ⏱️  Min:     ${stats.min.toFixed(2)}ms
  ⏱️  Max:     ${stats.max.toFixed(2)}ms
  ⏱️  Mean:    ${stats.mean.toFixed(2)}ms
  ⏱️  Median:  ${stats.median.toFixed(2)}ms
  ⏱️  95th:    ${stats.p95.toFixed(2)}ms
  ⏱️  99th:    ${stats.p99.toFixed(2)}ms
  📏 StdDev:  ${stats.stdDev.toFixed(2)}ms
  🧠 Memory:  ${(stats.memory.meanHeapDelta / 1024 / 1024).toFixed(2)}MB avg heap
    `);
  }

  /**
   * Generate performance report
   */
  async generateReport() {
    const reportPath = path.join(__dirname, 'benchmark-report.json');
    const report = {
      timestamp: new Date().toISOString(),
      environment: {
        nodeVersion: process.version,
        platform: process.platform,
        arch: process.arch,
        cpus: require('os').cpus().length,
        totalMemory: require('os').totalmem(),
        freeMemory: require('os').freemem()
      },
      results: this.results,
      summary: this.generateSummary()
    };

    await fs.writeFile(reportPath, JSON.stringify(report, null, 2));
    console.log(`\n📋 Performance report saved to: ${reportPath}`);
    
    return report;
  }

  /**
   * Generate benchmark summary
   */
  generateSummary() {
    if (this.results.length === 0) return null;

    const summary = {
      totalBenchmarks: this.results.length,
      overallMean: this.results.reduce((sum, r) => sum + r.mean, 0) / this.results.length,
      fastestTest: this.results.reduce((fastest, r) => r.mean < fastest.mean ? r : fastest),
      slowestTest: this.results.reduce((slowest, r) => r.mean > slowest.mean ? r : slowest),
      memoryHeaviestTest: this.results.reduce((heaviest, r) => 
        r.memory.meanHeapDelta > heaviest.memory.meanHeapDelta ? r : heaviest
      )
    };

    return summary;
  }
}

// Benchmark test implementations
class BenchmarkTests {
  constructor(benchmark) {
    this.benchmark = benchmark;
    this.setupMocks();
  }

  setupMocks() {
    // Initialize mocked services
    this.cosmosClient = mockAzureServices.createMockCosmosClient();
    this.blobService = mockAzureServices.createMockBlobServiceClient();
    this.searchClient = mockAzureServices.createMockSearchClient();
    this.openaiClient = mockOpenAIClient.createMockOpenAIClient();
  }

  /**
   * Test document processing pipeline performance
   */
  async runDocumentProcessingBenchmark() {
    return this.benchmark.benchmark('Document Processing Pipeline', async () => {
      // Simulate document upload
      const mockFile = Buffer.from('Test document content'.repeat(1000));
      
      // Upload to blob storage
      await this.blobService.getContainerClient('documents')
        .getBlobClient('test-doc.pdf')
        .upload(mockFile, mockFile.length);

      // Store metadata in Cosmos
      const metadata = {
        id: `test-doc-${Date.now()}`,
        municipalityId: 'test-municipality',
        originalFilename: 'test-doc.pdf',
        fileSize: mockFile.length,
        processingStatus: 'PENDING'
      };

      await this.cosmosClient.database('TestDB')
        .container('documents')
        .items.create(metadata);

      // Index for search
      await this.searchClient.uploadDocuments([{
        id: metadata.id,
        content: 'Test document content',
        municipalityId: metadata.municipalityId
      }]);

      return metadata;
    }, { iterations: 50 });
  }

  /**
   * Test search performance with various query complexities
   */
  async runSearchBenchmark() {
    // Simple search
    await this.benchmark.benchmark('Simple Document Search', async () => {
      return this.searchClient.search('zoning requirements', {
        top: 10,
        includeTotalCount: true
      });
    });

    // Complex search with filters
    await this.benchmark.benchmark('Complex Document Search', async () => {
      return this.searchClient.search('residential setback requirements', {
        top: 20,
        filter: "category eq 'ZONING' and documentType eq 'UDO'",
        facets: ['category', 'documentType', 'tags'],
        orderBy: ['score desc', 'uploadedAt desc'],
        includeTotalCount: true
      });
    });

    // Semantic search
    await this.benchmark.benchmark('Semantic Search', async () => {
      return this.searchClient.search('What are the rules for building near property lines?', {
        top: 10,
        queryType: 'semantic',
        semanticConfiguration: 'default-semantic-config'
      });
    });
  }

  /**
   * Test AI Assistant response performance
   */
  async runAssistantBenchmark() {
    return this.benchmark.benchmark('AI Assistant Response', async () => {
      // Create thread
      const thread = await this.openaiClient.beta.threads.create({
        metadata: { municipalityId: 'test-municipality' }
      });

      // Send message
      const message = await this.openaiClient.beta.threads.messages.create(
        thread.id,
        {
          role: 'user',
          content: 'What are the setback requirements for residential properties?'
        }
      );

      // Create run
      const run = await this.openaiClient.beta.threads.runs.create(
        thread.id,
        { assistant_id: 'test-assistant-id' }
      );

      // Simulate response processing
      const response = await this.openaiClient.beta.threads.runs.retrieve(
        thread.id,
        run.id
      );

      return { thread, message, run, response };
    }, { iterations: 25 });
  }

  /**
   * Test database query performance
   */
  async runDatabaseBenchmark() {
    // Single document retrieval
    await this.benchmark.benchmark('Single Document Retrieval', async () => {
      return this.cosmosClient.database('TestDB')
        .container('documents')
        .item('test-doc-id', 'test-municipality')
        .read();
    });

    // Municipality documents query
    await this.benchmark.benchmark('Municipality Documents Query', async () => {
      const query = {
        query: 'SELECT * FROM d WHERE d.municipalityId = @municipalityId AND d.processingStatus = @status',
        parameters: [
          { name: '@municipalityId', value: 'test-municipality' },
          { name: '@status', value: 'COMPLETED' }
        ]
      };

      return this.cosmosClient.database('TestDB')
        .container('documents')
        .items.query(query)
        .fetchAll();
    });

    // Complex aggregation query
    await this.benchmark.benchmark('Document Analytics Query', async () => {
      const query = {
        query: `
          SELECT 
            d.category,
            COUNT(1) as count,
            AVG(d.qualityScore) as avgQuality
          FROM d 
          WHERE d.municipalityId = @municipalityId 
          GROUP BY d.category
        `,
        parameters: [
          { name: '@municipalityId', value: 'test-municipality' }
        ]
      };

      return this.cosmosClient.database('TestDB')
        .container('documents')
        .items.query(query)
        .fetchAll();
    });
  }

  /**
   * Test memory-intensive operations
   */
  async runMemoryBenchmark() {
    return this.benchmark.benchmark('Large Document Processing', async () => {
      // Simulate processing a large document
      const largeContent = 'A'.repeat(10 * 1024 * 1024); // 10MB string
      
      // Chunk the content
      const chunkSize = 1000;
      const chunks = [];
      
      for (let i = 0; i < largeContent.length; i += chunkSize) {
        chunks.push({
          id: `chunk-${i / chunkSize}`,
          content: largeContent.slice(i, i + chunkSize),
          position: i
        });
      }

      // Process chunks (simulate embedding generation)
      const processedChunks = chunks.map(chunk => ({
        ...chunk,
        embedding: new Array(1536).fill(0).map(() => Math.random()) // Simulate OpenAI embedding
      }));

      return processedChunks.length;
    }, { iterations: 10 });
  }

  /**
   * Run all benchmarks
   */
  async runAllBenchmarks() {
    console.log('🚀 Starting UDO Assistant Performance Benchmarks');
    console.log('================================================');

    try {
      await this.runDocumentProcessingBenchmark();
      await this.runSearchBenchmark();
      await this.runAssistantBenchmark();
      await this.runDatabaseBenchmark();
      await this.runMemoryBenchmark();

      const report = await this.benchmark.generateReport();
      
      console.log('\n🎯 Benchmark Summary:');
      console.log(`Total benchmarks: ${report.summary.totalBenchmarks}`);
      console.log(`Overall mean: ${report.summary.overallMean.toFixed(2)}ms`);
      console.log(`Fastest: ${report.summary.fastestTest.name} (${report.summary.fastestTest.mean.toFixed(2)}ms)`);
      console.log(`Slowest: ${report.summary.slowestTest.name} (${report.summary.slowestTest.mean.toFixed(2)}ms)`);

      return report;
    } catch (error) {
      console.error('❌ Benchmark failed:', error);
      throw error;
    }
  }
}

// Main execution
async function main() {
  const benchmark = new PerformanceBenchmark();
  const tests = new BenchmarkTests(benchmark);
  
  try {
    await tests.runAllBenchmarks();
    console.log('\n✅ All benchmarks completed successfully!');
    process.exit(0);
  } catch (error) {
    console.error('\n❌ Benchmark suite failed:', error);
    process.exit(1);
  }
}

// Run if called directly
if (require.main === module) {
  main();
}

module.exports = { PerformanceBenchmark, BenchmarkTests };