/**
 * Integration tests for CosmosDB operations
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach } from '@jest/globals';
import { CosmosClient, Database, Container } from '@azure/cosmos';
import { TestContainer } from 'testcontainers';
import { mockMunicipalitySmall, createMockMunicipality } from '@shared/fixtures/municipalities';
import { mockDocumentMetadata, createMockDocument } from '@shared/fixtures/documents';
import { mockMunicipalityAssistant } from '@shared/fixtures/assistants';

describe('CosmosDB Integration Tests', () => {
  let cosmosContainer: TestContainer;
  let cosmosClient: CosmosClient;
  let database: Database;
  let municipalitiesContainer: Container;
  let documentsContainer: Container;
  let assistantsContainer: Container;

  beforeAll(async () => {
    // Start CosmosDB emulator container
    cosmosContainer = await new TestContainer('mcr.microsoft.com/cosmosdb/linux/azure-cosmos-emulator:latest')
      .withExposedPorts(8081, 10251, 10252, 10253, 10254)
      .withEnvironment({
        AZURE_COSMOS_EMULATOR_PARTITION_COUNT: '3',
        AZURE_COSMOS_EMULATOR_ENABLE_DATA_PERSISTENCE: 'false'
      })
      .start();

    const endpoint = `https://${cosmosContainer.getHost()}:${cosmosContainer.getMappedPort(8081)}`;
    
    // Initialize Cosmos client
    cosmosClient = new CosmosClient({
      endpoint,
      key: 'C2y6yDjf5/R+ob0N8A7Cgv30VRDJIWEHLM+4QDU5DE2nQ9nDuVTqobD4b8mGGyPMbIZnqyMsEcaGQy67XIw/Jw==', // Emulator key
      connectionPolicy: {
        enableEndpointDiscovery: false
      }
    });

    // Create database and containers
    const { database: db } = await cosmosClient.databases.createIfNotExists({
      id: 'TestDatabase'
    });
    database = db;

    const { container: municipalities } = await database.containers.createIfNotExists({
      id: 'municipalities',
      partitionKey: '/id'
    });
    municipalitiesContainer = municipalities;

    const { container: documents } = await database.containers.createIfNotExists({
      id: 'documents',
      partitionKey: '/municipalityId'
    });
    documentsContainer = documents;

    const { container: assistants } = await database.containers.createIfNotExists({
      id: 'assistants',
      partitionKey: '/municipalityId'
    });
    assistantsContainer = assistants;
  }, 60000); // Increase timeout for container startup

  afterAll(async () => {
    if (cosmosContainer) {
      await cosmosContainer.stop();
    }
  });

  beforeEach(async () => {
    // Clean up containers before each test
    await clearContainer(municipalitiesContainer);
    await clearContainer(documentsContainer);
    await clearContainer(assistantsContainer);
  });

  describe('Municipality Operations', () => {
    it('should create and retrieve a municipality', async () => {
      const municipality = createMockMunicipality({
        id: 'integration-test-municipality'
      });

      // Create municipality
      const { resource: created } = await municipalitiesContainer.items.create(municipality);
      expect(created).toBeDefined();
      expect(created.id).toBe(municipality.id);

      // Retrieve municipality
      const { resource: retrieved } = await municipalitiesContainer.item(
        municipality.id, 
        municipality.id
      ).read();

      expect(retrieved).toBeDefined();
      expect(retrieved.name).toBe(municipality.name);
      expect(retrieved.type).toBe(municipality.type);
      expect(retrieved.size).toBe(municipality.size);
    });

    it('should update municipality settings', async () => {
      const municipality = createMockMunicipality();
      
      // Create municipality
      await municipalitiesContainer.items.create(municipality);

      // Update settings
      const updatedSettings = {
        ...municipality.settings,
        responseSettings: {
          ...municipality.settings.responseSettings,
          maxLength: 3000,
          simplifyLanguage: true
        }
      };

      const updatedMunicipality = {
        ...municipality,
        settings: updatedSettings
      };

      const { resource: updated } = await municipalitiesContainer.item(
        municipality.id,
        municipality.id
      ).replace(updatedMunicipality);

      expect(updated.settings.responseSettings.maxLength).toBe(3000);
      expect(updated.settings.responseSettings.simplifyLanguage).toBe(true);
    });

    it('should query municipalities by type and size', async () => {
      const municipalities = [
        createMockMunicipality({ id: 'city-small', type: 'city', size: 'small' }),
        createMockMunicipality({ id: 'city-large', type: 'city', size: 'large' }),
        createMockMunicipality({ id: 'county-medium', type: 'county', size: 'medium' })
      ];

      // Create municipalities
      for (const municipality of municipalities) {
        await municipalitiesContainer.items.create(municipality);
      }

      // Query cities only
      const cityQuery = {
        query: 'SELECT * FROM m WHERE m.type = @type',
        parameters: [{ name: '@type', value: 'city' }]
      };

      const { resources: cities } = await municipalitiesContainer.items.query(cityQuery).fetchAll();
      expect(cities).toHaveLength(2);
      expect(cities.every(m => m.type === 'city')).toBe(true);

      // Query small municipalities
      const smallQuery = {
        query: 'SELECT * FROM m WHERE m.size = @size',
        parameters: [{ name: '@size', value: 'small' }]
      };

      const { resources: small } = await municipalitiesContainer.items.query(smallQuery).fetchAll();
      expect(small).toHaveLength(1);
      expect(small[0].size).toBe('small');
    });

    it('should handle concurrent municipality updates', async () => {
      const municipality = createMockMunicipality();
      await municipalitiesContainer.items.create(municipality);

      // Simulate concurrent updates
      const updatePromises = Array.from({ length: 5 }, async (_, index) => {
        const updatedMunicipality = {
          ...municipality,
          population: municipality.population + index * 1000,
          updatedAt: new Date()
        };

        return municipalitiesContainer.item(
          municipality.id,
          municipality.id
        ).replace(updatedMunicipality);
      });

      const results = await Promise.allSettled(updatePromises);
      const successful = results.filter(r => r.status === 'fulfilled');
      
      // At least one update should succeed
      expect(successful.length).toBeGreaterThan(0);
    });
  });

  describe('Document Operations', () => {
    it('should create and query documents by municipality', async () => {
      const documents = [
        createMockDocument({
          id: 'doc-1',
          municipalityId: 'test-municipality-1',
          title: 'Zoning Ordinance'
        }),
        createMockDocument({
          id: 'doc-2',
          municipalityId: 'test-municipality-1',
          title: 'Building Code'
        }),
        createMockDocument({
          id: 'doc-3',
          municipalityId: 'test-municipality-2',
          title: 'Design Manual'
        })
      ];

      // Create documents
      for (const doc of documents) {
        await documentsContainer.items.create(doc);
      }

      // Query documents for municipality-1
      const query = {
        query: 'SELECT * FROM d WHERE d.municipalityId = @municipalityId',
        parameters: [{ name: '@municipalityId', value: 'test-municipality-1' }]
      };

      const { resources: municipalityDocs } = await documentsContainer.items
        .query(query)
        .fetchAll();

      expect(municipalityDocs).toHaveLength(2);
      expect(municipalityDocs.every(d => d.municipalityId === 'test-municipality-1')).toBe(true);
    });

    it('should filter documents by processing status', async () => {
      const documents = [
        createMockDocument({ 
          id: 'doc-completed', 
          processingStatus: 'COMPLETED',
          qualityScore: 0.9 
        }),
        createMockDocument({ 
          id: 'doc-pending', 
          processingStatus: 'PENDING' 
        }),
        createMockDocument({ 
          id: 'doc-failed', 
          processingStatus: 'FAILED' 
        })
      ];

      for (const doc of documents) {
        await documentsContainer.items.create(doc);
      }

      // Query completed documents with high quality
      const query = {
        query: `SELECT * FROM d 
                WHERE d.processingStatus = @status 
                AND d.qualityScore >= @minQuality`,
        parameters: [
          { name: '@status', value: 'COMPLETED' },
          { name: '@minQuality', value: 0.8 }
        ]
      };

      const { resources: qualityDocs } = await documentsContainer.items
        .query(query)
        .fetchAll();

      expect(qualityDocs).toHaveLength(1);
      expect(qualityDocs[0].id).toBe('doc-completed');
    });

    it('should handle large document batches efficiently', async () => {
      const batchSize = 100;
      const documents = Array.from({ length: batchSize }, (_, index) =>
        createMockDocument({
          id: `batch-doc-${index}`,
          municipalityId: 'batch-test-municipality',
          title: `Document ${index}`,
          fileSize: Math.random() * 10000000 // Random file size up to 10MB
        })
      );

      const startTime = Date.now();

      // Create documents in parallel batches
      const batchPromises = [];
      const chunkSize = 10;

      for (let i = 0; i < documents.length; i += chunkSize) {
        const chunk = documents.slice(i, i + chunkSize);
        const chunkPromise = Promise.all(
          chunk.map(doc => documentsContainer.items.create(doc))
        );
        batchPromises.push(chunkPromise);
      }

      await Promise.all(batchPromises);
      const endTime = Date.now();

      // Verify all documents were created
      const { resources: allDocs } = await documentsContainer.items
        .query({
          query: 'SELECT * FROM d WHERE d.municipalityId = @municipalityId',
          parameters: [{ name: '@municipalityId', value: 'batch-test-municipality' }]
        })
        .fetchAll();

      expect(allDocs).toHaveLength(batchSize);
      expect(endTime - startTime).toBeLessThan(30000); // Should complete within 30 seconds
    });
  });

  describe('Assistant Operations', () => {
    it('should manage assistant lifecycles', async () => {
      const assistant = {
        ...mockMunicipalityAssistant,
        id: 'integration-test-assistant'
      };

      // Create assistant
      const { resource: created } = await assistantsContainer.items.create(assistant);
      expect(created.isActive).toBe(true);

      // Update performance metrics
      const updatedAssistant = {
        ...created,
        performance: {
          ...created.performance,
          totalConversations: 100,
          userSatisfactionScore: 0.95,
          lastUpdated: new Date()
        }
      };

      const { resource: updated } = await assistantsContainer.item(
        assistant.id,
        assistant.municipalityId
      ).replace(updatedAssistant);

      expect(updated.performance.totalConversations).toBe(100);
      expect(updated.performance.userSatisfactionScore).toBe(0.95);

      // Deactivate assistant
      const deactivatedAssistant = {
        ...updated,
        isActive: false
      };

      const { resource: deactivated } = await assistantsContainer.item(
        assistant.id,
        assistant.municipalityId
      ).replace(deactivatedAssistant);

      expect(deactivated.isActive).toBe(false);
    });

    it('should query assistants by type and municipality', async () => {
      const assistants = [
        { ...mockMunicipalityAssistant, id: 'assistant-1', assistantType: 'citizen', municipalityId: 'municipality-1' },
        { ...mockMunicipalityAssistant, id: 'assistant-2', assistantType: 'professional', municipalityId: 'municipality-1' },
        { ...mockMunicipalityAssistant, id: 'assistant-3', assistantType: 'citizen', municipalityId: 'municipality-2' }
      ];

      for (const assistant of assistants) {
        await assistantsContainer.items.create(assistant);
      }

      // Query citizen assistants for municipality-1
      const query = {
        query: `SELECT * FROM a 
                WHERE a.municipalityId = @municipalityId 
                AND a.assistantType = @assistantType 
                AND a.isActive = true`,
        parameters: [
          { name: '@municipalityId', value: 'municipality-1' },
          { name: '@assistantType', value: 'citizen' }
        ]
      };

      const { resources: citizenAssistants } = await assistantsContainer.items
        .query(query)
        .fetchAll();

      expect(citizenAssistants).toHaveLength(1);
      expect(citizenAssistants[0].assistantType).toBe('citizen');
      expect(citizenAssistants[0].municipalityId).toBe('municipality-1');
    });
  });

  describe('Cross-Container Operations', () => {
    it('should maintain referential integrity across containers', async () => {
      // Create municipality
      const municipality = createMockMunicipality({ id: 'ref-test-municipality' });
      await municipalitiesContainer.items.create(municipality);

      // Create documents for this municipality
      const document = createMockDocument({
        id: 'ref-test-document',
        municipalityId: municipality.id
      });
      await documentsContainer.items.create(document);

      // Create assistant for this municipality
      const assistant = {
        ...mockMunicipalityAssistant,
        id: 'ref-test-assistant',
        municipalityId: municipality.id
      };
      await assistantsContainer.items.create(assistant);

      // Verify relationships
      const docQuery = {
        query: 'SELECT * FROM d WHERE d.municipalityId = @municipalityId',
        parameters: [{ name: '@municipalityId', value: municipality.id }]
      };

      const { resources: relatedDocs } = await documentsContainer.items
        .query(docQuery)
        .fetchAll();

      const assistantQuery = {
        query: 'SELECT * FROM a WHERE a.municipalityId = @municipalityId',
        parameters: [{ name: '@municipalityId', value: municipality.id }]
      };

      const { resources: relatedAssistants } = await assistantsContainer.items
        .query(assistantQuery)
        .fetchAll();

      expect(relatedDocs).toHaveLength(1);
      expect(relatedAssistants).toHaveLength(1);
      expect(relatedDocs[0].municipalityId).toBe(municipality.id);
      expect(relatedAssistants[0].municipalityId).toBe(municipality.id);
    });
  });
});

// Helper function to clear container contents
async function clearContainer(container: Container): Promise<void> {
  const { resources } = await container.items.readAll().fetchAll();
  const deletePromises = resources.map(item => 
    container.item(item.id, item.id || item.municipalityId).delete()
  );
  await Promise.allSettled(deletePromises);
}