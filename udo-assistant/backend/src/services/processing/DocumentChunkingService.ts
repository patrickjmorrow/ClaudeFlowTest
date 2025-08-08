import {
  DocumentStructure,
  Section,
  DocumentChunk,
  ChunkType,
  ChunkMetadata,
  ChunkContext,
  ContentPosition
} from '../../types/document.types';
import { v4 as uuidv4 } from 'uuid';

interface ChunkingStrategy {
  maxChunkSize: number;
  overlapSize: number;
  preserveStructure: boolean;
  minChunkSize: number;
  prioritizeSections: boolean;
}

interface LegalChunkingConfig {
  sectionStrategy: ChunkingStrategy;
  definitionStrategy: ChunkingStrategy;
  tableStrategy: ChunkingStrategy;
  citationStrategy: ChunkingStrategy;
}

export class DocumentChunkingService {
  private readonly defaultConfig: LegalChunkingConfig = {
    sectionStrategy: {
      maxChunkSize: 1500,
      overlapSize: 200,
      preserveStructure: true,
      minChunkSize: 300,
      prioritizeSections: true
    },
    definitionStrategy: {
      maxChunkSize: 800,
      overlapSize: 100,
      preserveStructure: true,
      minChunkSize: 100,
      prioritizeSections: false
    },
    tableStrategy: {
      maxChunkSize: 2000,
      overlapSize: 0,
      preserveStructure: true,
      minChunkSize: 50,
      prioritizeSections: false
    },
    citationStrategy: {
      maxChunkSize: 1000,
      overlapSize: 150,
      preserveStructure: true,
      minChunkSize: 200,
      prioritizeSections: false
    }
  };

  async chunkDocument(
    documentId: string,
    structure: DocumentStructure,
    fullText: string,
    config?: Partial<LegalChunkingConfig>
  ): Promise<DocumentChunk[]> {
    const chunkingConfig = { ...this.defaultConfig, ...config };
    const chunks: DocumentChunk[] = [];

    // Step 1: Chunk sections hierarchically
    const sectionChunks = await this.chunkSections(
      documentId,
      structure.sections,
      chunkingConfig.sectionStrategy
    );
    chunks.push(...sectionChunks);

    // Step 2: Create specialized chunks for tables
    const tableChunks = await this.chunkTables(
      documentId,
      structure.tables,
      chunkingConfig.tableStrategy
    );
    chunks.push(...tableChunks);

    // Step 3: Create definition chunks for glossary terms
    const definitionChunks = await this.chunkDefinitions(
      documentId,
      structure.glossaryTerms,
      fullText,
      chunkingConfig.definitionStrategy
    );
    chunks.push(...definitionChunks);

    // Step 4: Create citation context chunks
    const citationChunks = await this.chunkCitations(
      documentId,
      structure.citations,
      fullText,
      chunkingConfig.citationStrategy
    );
    chunks.push(...citationChunks);

    // Step 5: Add cross-references and relationships
    await this.enhanceChunksWithRelationships(chunks, structure);

    // Step 6: Calculate importance scores
    await this.calculateImportanceScores(chunks, structure);

    // Step 7: Validate and optimize chunks
    return this.validateAndOptimizeChunks(chunks);
  }

  private async chunkSections(
    documentId: string,
    sections: Section[],
    strategy: ChunkingStrategy
  ): Promise<DocumentChunk[]> {
    const chunks: DocumentChunk[] = [];

    for (const section of sections) {
      // Process main section
      const sectionChunks = await this.chunkSectionContent(
        documentId,
        section,
        strategy,
        []
      );
      chunks.push(...sectionChunks);

      // Recursively process subsections
      if (section.subsections && section.subsections.length > 0) {
        const subsectionChunks = await this.chunkSections(
          documentId,
          section.subsections,
          strategy
        );
        chunks.push(...subsectionChunks);
      }
    }

    return chunks;
  }

  private async chunkSectionContent(
    documentId: string,
    section: Section,
    strategy: ChunkingStrategy,
    sectionPath: string[]
  ): Promise<DocumentChunk[]> {
    const chunks: DocumentChunk[] = [];
    const content = section.content;
    const currentPath = [...sectionPath, section.title];

    if (content.length <= strategy.maxChunkSize) {
      // Section fits in one chunk
      chunks.push(this.createChunk(
        documentId,
        content,
        ChunkType.SECTION,
        {
          sectionTitle: section.title,
          sectionPath: currentPath,
          pageNumbers: section.pageNumbers,
          wordCount: this.countWords(content),
          chunkIndex: 0,
          totalChunks: 1,
          overlapWith: [],
          legalReferences: this.extractLegalReferences(content),
          importance: this.calculateSectionImportance(section)
        },
        section.position,
        {
          precedingText: '',
          followingText: '',
          parentSection: sectionPath.join(' > '),
          relatedChunks: [],
          legalHierarchy: currentPath
        }
      ));
    } else {
      // Split section into multiple chunks
      const subChunks = this.splitContentIntoChunks(
        content,
        strategy.maxChunkSize,
        strategy.overlapSize,
        strategy.minChunkSize
      );

      for (let i = 0; i < subChunks.length; i++) {
        const chunk = subChunks[i];
        const precedingText = i > 0 ? subChunks[i - 1].slice(-strategy.overlapSize) : '';
        const followingText = i < subChunks.length - 1 ? subChunks[i + 1].slice(0, strategy.overlapSize) : '';

        chunks.push(this.createChunk(
          documentId,
          chunk,
          ChunkType.SECTION,
          {
            sectionTitle: section.title,
            sectionPath: currentPath,
            pageNumbers: section.pageNumbers,
            wordCount: this.countWords(chunk),
            chunkIndex: i,
            totalChunks: subChunks.length,
            overlapWith: this.getOverlapChunkIds(chunks, i),
            legalReferences: this.extractLegalReferences(chunk),
            importance: this.calculateSectionImportance(section)
          },
          this.adjustPositionForChunk(section.position, i, subChunks.length),
          {
            precedingText,
            followingText,
            parentSection: sectionPath.join(' > '),
            relatedChunks: [],
            legalHierarchy: currentPath
          }
        ));
      }
    }

    return chunks;
  }

  private async chunkTables(
    documentId: string,
    tables: any[],
    strategy: ChunkingStrategy
  ): Promise<DocumentChunk[]> {
    const chunks: DocumentChunk[] = [];

    for (const table of tables) {
      const tableContent = this.tableToText(table);
      
      chunks.push(this.createChunk(
        documentId,
        tableContent,
        ChunkType.TABLE,
        {
          sectionTitle: table.title || `Table ${table.id}`,
          sectionPath: ['Tables', table.title || table.id],
          pageNumbers: [table.pageNumber],
          wordCount: this.countWords(tableContent),
          chunkIndex: 0,
          totalChunks: 1,
          overlapWith: [],
          legalReferences: this.extractLegalReferences(tableContent),
          importance: 0.8 // Tables are generally important
        },
        table.position,
        {
          precedingText: '',
          followingText: '',
          parentSection: 'Tables',
          relatedChunks: [],
          legalHierarchy: ['Tables']
        }
      ));
    }

    return chunks;
  }

  private async chunkDefinitions(
    documentId: string,
    glossaryTerms: any[],
    fullText: string,
    strategy: ChunkingStrategy
  ): Promise<DocumentChunk[]> {
    const chunks: DocumentChunk[] = [];

    for (const term of glossaryTerms) {
      if (!term.definition) continue;

      // Create definition chunk with surrounding context
      const definitionContext = this.extractDefinitionContext(term, fullText);
      
      chunks.push(this.createChunk(
        documentId,
        definitionContext,
        ChunkType.DEFINITION,
        {
          sectionTitle: `Definition: ${term.term}`,
          sectionPath: ['Definitions', term.term],
          pageNumbers: [1], // TODO: Extract actual page number
          wordCount: this.countWords(definitionContext),
          chunkIndex: 0,
          totalChunks: 1,
          overlapWith: [],
          legalReferences: [term.term],
          importance: term.importance
        },
        { startIndex: 0, endIndex: definitionContext.length },
        {
          precedingText: '',
          followingText: '',
          parentSection: 'Definitions',
          relatedChunks: [],
          legalHierarchy: ['Definitions', term.term]
        }
      ));
    }

    return chunks;
  }

  private async chunkCitations(
    documentId: string,
    citations: any[],
    fullText: string,
    strategy: ChunkingStrategy
  ): Promise<DocumentChunk[]> {
    const chunks: DocumentChunk[] = [];
    const citationGroups = this.groupCitationsByContext(citations, fullText);

    for (const group of citationGroups) {
      const citationContext = this.extractCitationContext(group, fullText);
      
      chunks.push(this.createChunk(
        documentId,
        citationContext,
        ChunkType.CITATION,
        {
          sectionTitle: `Citations: ${group.map(c => c.text).join(', ')}`,
          sectionPath: ['Citations'],
          pageNumbers: group.map(c => c.pageNumber),
          wordCount: this.countWords(citationContext),
          chunkIndex: 0,
          totalChunks: 1,
          overlapWith: [],
          legalReferences: group.map(c => c.text),
          importance: 0.7 // Citations are moderately important
        },
        { startIndex: 0, endIndex: citationContext.length },
        {
          precedingText: '',
          followingText: '',
          parentSection: 'Citations',
          relatedChunks: [],
          legalHierarchy: ['Citations']
        }
      ));
    }

    return chunks;
  }

  private createChunk(
    documentId: string,
    content: string,
    type: ChunkType,
    metadata: ChunkMetadata,
    position: ContentPosition,
    context: ChunkContext
  ): DocumentChunk {
    return {
      id: uuidv4(),
      documentId,
      content: content.trim(),
      type,
      metadata,
      position,
      context
    };
  }

  private splitContentIntoChunks(
    content: string,
    maxChunkSize: number,
    overlapSize: number,
    minChunkSize: number
  ): string[] {
    const chunks: string[] = [];
    const sentences = this.splitIntoSentences(content);
    
    let currentChunk = '';
    let currentChunkSize = 0;

    for (const sentence of sentences) {
      const sentenceLength = sentence.length;

      // If adding this sentence would exceed max size, finalize current chunk
      if (currentChunkSize + sentenceLength > maxChunkSize && currentChunk.length >= minChunkSize) {
        chunks.push(currentChunk.trim());
        
        // Start new chunk with overlap from previous chunk
        const overlapText = this.getLastNChars(currentChunk, overlapSize);
        currentChunk = overlapText + ' ' + sentence;
        currentChunkSize = currentChunk.length;
      } else {
        currentChunk += (currentChunk ? ' ' : '') + sentence;
        currentChunkSize += sentenceLength;
      }
    }

    // Add final chunk if it has content
    if (currentChunk.trim().length >= minChunkSize) {
      chunks.push(currentChunk.trim());
    } else if (chunks.length > 0) {
      // Merge small final chunk with previous chunk
      chunks[chunks.length - 1] += ' ' + currentChunk.trim();
    }

    return chunks.filter(chunk => chunk.length > 0);
  }

  private splitIntoSentences(text: string): string[] {
    // Smart sentence splitting that handles legal document conventions
    const sentences = text.split(/(?<=[.!?])\s+(?=[A-Z])/);
    
    // Handle special legal document patterns
    const refinedSentences: string[] = [];
    
    for (const sentence of sentences) {
      // Don't split on common abbreviations
      if (this.containsCommonAbbreviation(sentence)) {
        if (refinedSentences.length > 0) {
          refinedSentences[refinedSentences.length - 1] += ' ' + sentence;
        } else {
          refinedSentences.push(sentence);
        }
      } else {
        refinedSentences.push(sentence);
      }
    }

    return refinedSentences.filter(s => s.trim().length > 0);
  }

  private containsCommonAbbreviation(text: string): boolean {
    const abbreviations = ['etc.', 'e.g.', 'i.e.', 'cf.', 'vs.', 'Inc.', 'Corp.', 'Ltd.', 'Co.'];
    const lastTwoWords = text.trim().split(' ').slice(-2).join(' ').toLowerCase();
    
    return abbreviations.some(abbrev => lastTwoWords.includes(abbrev.toLowerCase()));
  }

  private getLastNChars(text: string, n: number): string {
    if (text.length <= n) return text;
    
    // Try to break at word boundary
    const substring = text.slice(-n);
    const spaceIndex = substring.indexOf(' ');
    
    return spaceIndex > 0 ? substring.slice(spaceIndex + 1) : substring;
  }

  private async enhanceChunksWithRelationships(
    chunks: DocumentChunk[],
    structure: DocumentStructure
  ): Promise<void> {
    // Add relationships between chunks based on cross-references
    for (const chunk of chunks) {
      chunk.context.relatedChunks = this.findRelatedChunks(chunk, chunks, structure);
    }

    // Update overlap references
    this.updateOverlapReferences(chunks);
  }

  private findRelatedChunks(
    targetChunk: DocumentChunk,
    allChunks: DocumentChunk[],
    structure: DocumentStructure
  ): string[] {
    const relatedIds: string[] = [];

    // Find chunks in the same section hierarchy
    const sameSectionChunks = allChunks.filter(chunk => 
      chunk.id !== targetChunk.id &&
      chunk.metadata.sectionPath.some(path => 
        targetChunk.metadata.sectionPath.includes(path)
      )
    );

    relatedIds.push(...sameSectionChunks.slice(0, 3).map(c => c.id)); // Limit to 3

    // Find chunks with overlapping legal references
    const sharedReferenceChunks = allChunks.filter(chunk =>
      chunk.id !== targetChunk.id &&
      chunk.metadata.legalReferences.some(ref =>
        targetChunk.metadata.legalReferences.includes(ref)
      )
    );

    relatedIds.push(...sharedReferenceChunks.slice(0, 2).map(c => c.id)); // Limit to 2

    return [...new Set(relatedIds)]; // Remove duplicates
  }

  private updateOverlapReferences(chunks: DocumentChunk[]): void {
    for (let i = 0; i < chunks.length; i++) {
      const chunk = chunks[i];
      const overlapWith: string[] = [];

      // Check for content overlap with adjacent chunks from same document
      const sameDocChunks = chunks.filter(c => 
        c.documentId === chunk.documentId && 
        c.id !== chunk.id
      );

      for (const otherChunk of sameDocChunks) {
        if (this.hasContentOverlap(chunk, otherChunk)) {
          overlapWith.push(otherChunk.id);
        }
      }

      chunk.metadata.overlapWith = overlapWith;
    }
  }

  private hasContentOverlap(chunk1: DocumentChunk, chunk2: DocumentChunk): boolean {
    const content1 = chunk1.content.toLowerCase();
    const content2 = chunk2.content.toLowerCase();
    
    // Check for significant text overlap (at least 50 characters)
    const minOverlapLength = 50;
    
    for (let i = 0; i <= content1.length - minOverlapLength; i++) {
      const substring = content1.slice(i, i + minOverlapLength);
      if (content2.includes(substring)) {
        return true;
      }
    }
    
    return false;
  }

  private async calculateImportanceScores(
    chunks: DocumentChunk[],
    structure: DocumentStructure
  ): Promise<void> {
    for (const chunk of chunks) {
      let importance = 0.5; // Base importance

      // Boost importance for definition chunks
      if (chunk.type === ChunkType.DEFINITION) {
        importance += 0.3;
      }

      // Boost importance for chunks with many legal references
      if (chunk.metadata.legalReferences.length > 3) {
        importance += 0.2;
      }

      // Boost importance for section headers
      if (chunk.metadata.sectionTitle && chunk.content.includes(chunk.metadata.sectionTitle)) {
        importance += 0.1;
      }

      // Boost importance for shorter chunks (likely more focused)
      if (chunk.metadata.wordCount < 100) {
        importance += 0.1;
      }

      // Boost importance for tables
      if (chunk.type === ChunkType.TABLE) {
        importance += 0.2;
      }

      // Normalize to 0-1 range
      chunk.metadata.importance = Math.min(importance, 1.0);
    }
  }

  private validateAndOptimizeChunks(chunks: DocumentChunk[]): DocumentChunk[] {
    const validChunks: DocumentChunk[] = [];

    for (const chunk of chunks) {
      // Remove chunks that are too small or too large
      if (chunk.content.length < 50) {
        console.warn(`Skipping very small chunk: ${chunk.id}`);
        continue;
      }

      if (chunk.content.length > 5000) {
        console.warn(`Large chunk detected: ${chunk.id} (${chunk.content.length} chars)`);
        // Could split further if needed
      }

      // Ensure metadata consistency
      chunk.metadata.wordCount = this.countWords(chunk.content);
      
      validChunks.push(chunk);
    }

    return validChunks;
  }

  // Helper methods
  private countWords(text: string): number {
    return text.trim().split(/\s+/).filter(word => word.length > 0).length;
  }

  private extractLegalReferences(content: string): string[] {
    const references: string[] = [];
    const patterns = [
      /(?:Section|Sec\.|§)\s*(\d+(?:\.\d+)*)/gi,
      /(?:Chapter|Ch\.|Chap\.)\s*(\d+(?:\.\d+)*)/gi,
      /(?:Article|Art\.)\s*([IVXLCDM]+|\d+)/gi,
    ];

    for (const pattern of patterns) {
      let match;
      while ((match = pattern.exec(content)) !== null) {
        references.push(match[0]);
      }
    }

    return [...new Set(references)]; // Remove duplicates
  }

  private calculateSectionImportance(section: Section): number {
    let importance = 0.5;

    // Higher level sections are more important
    importance += (4 - Math.min(section.level, 4)) * 0.1;

    // Longer sections might be more important
    if (section.content.length > 1000) {
      importance += 0.1;
    }

    // Sections with subsections are likely more important
    if (section.subsections && section.subsections.length > 0) {
      importance += 0.2;
    }

    return Math.min(importance, 1.0);
  }

  private getOverlapChunkIds(existingChunks: DocumentChunk[], currentIndex: number): string[] {
    const overlapIds: string[] = [];
    
    if (currentIndex > 0 && existingChunks.length > 0) {
      overlapIds.push(existingChunks[existingChunks.length - 1].id);
    }

    return overlapIds;
  }

  private adjustPositionForChunk(
    originalPosition: ContentPosition,
    chunkIndex: number,
    totalChunks: number
  ): ContentPosition {
    if (!originalPosition.startIndex || !originalPosition.endIndex) {
      return originalPosition;
    }

    const totalLength = originalPosition.endIndex - originalPosition.startIndex;
    const chunkLength = Math.floor(totalLength / totalChunks);
    
    return {
      ...originalPosition,
      startIndex: originalPosition.startIndex + (chunkIndex * chunkLength),
      endIndex: originalPosition.startIndex + ((chunkIndex + 1) * chunkLength)
    };
  }

  private tableToText(table: any): string {
    if (!table.headers || !table.rows) return '';
    
    let text = table.title ? `${table.title}\n\n` : '';
    text += table.headers.join(' | ') + '\n';
    text += table.headers.map(() => '---').join(' | ') + '\n';
    
    for (const row of table.rows) {
      text += row.join(' | ') + '\n';
    }

    return text;
  }

  private extractDefinitionContext(term: any, fullText: string): string {
    const termRegex = new RegExp(`\\b${term.term}\\b[^.]*\\.`, 'gi');
    const matches = fullText.match(termRegex);
    
    if (matches && matches.length > 0) {
      // Return the first match with definition context
      return matches[0];
    }

    return term.definition || `${term.term}: ${term.context}`;
  }

  private groupCitationsByContext(citations: any[], fullText: string): any[][] {
    // Group citations that appear close to each other in the text
    const groups: any[][] = [];
    const processed = new Set<string>();

    for (const citation of citations) {
      if (processed.has(citation.id)) continue;

      const group = [citation];
      processed.add(citation.id);

      // Find other citations within 500 characters
      for (const otherCitation of citations) {
        if (otherCitation.id !== citation.id && !processed.has(otherCitation.id)) {
          // Simple proximity check - in practice, you'd calculate actual text positions
          if (Math.abs(otherCitation.pageNumber - citation.pageNumber) <= 1) {
            group.push(otherCitation);
            processed.add(otherCitation.id);
          }
        }
      }

      groups.push(group);
    }

    return groups;
  }

  private extractCitationContext(citationGroup: any[], fullText: string): string {
    const citationTexts = citationGroup.map(c => c.text);
    const contextPattern = new RegExp(
      `[^.]*(?:${citationTexts.join('|')})[^.]*\\.`,
      'gi'
    );

    const matches = fullText.match(contextPattern);
    return matches ? matches.join(' ') : citationTexts.join(', ');
  }
}