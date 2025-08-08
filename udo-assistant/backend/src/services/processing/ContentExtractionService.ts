import { BlobServiceClient } from '@azure/storage-blob';
import { DocumentAnalysisClient, AzureKeyCredential } from '@azure/ai-form-recognizer';
import mammoth from 'mammoth';
import { JSDOM } from 'jsdom';
import * as cheerio from 'cheerio';
import {
  DocumentMetadata,
  ProcessingResult,
  DocumentStructure,
  Section,
  Table,
  Figure,
  CrossReference,
  Citation,
  GlossaryTerm,
  QualityMetrics,
  ProcessingError,
  ErrorType,
  ErrorSeverity,
  FigureType,
  ReferenceType,
  CitationType,
  ContentPosition
} from '../../types/document.types';

interface ExtractionContext {
  documentId: string;
  municipalityId: string;
  originalFilename: string;
  mimeType: string;
  blobPath: string;
}

interface TextExtractionResult {
  text: string;
  confidence: number;
  metadata: any;
  pages?: PageInfo[];
}

interface PageInfo {
  pageNumber: number;
  text: string;
  tables: Table[];
  figures: Figure[];
  dimensions: { width: number; height: number };
}

export class ContentExtractionService {
  private blobService: BlobServiceClient;
  private documentIntelligence: DocumentAnalysisClient;
  private readonly containerName = 'documents';

  constructor(
    blobConnectionString: string,
    documentIntelligenceEndpoint: string,
    documentIntelligenceKey: string
  ) {
    this.blobService = BlobServiceClient.fromConnectionString(blobConnectionString);
    this.documentIntelligence = new DocumentAnalysisClient(
      documentIntelligenceEndpoint,
      new AzureKeyCredential(documentIntelligenceKey)
    );
  }

  async extractContent(
    metadata: DocumentMetadata,
    blobPath: string
  ): Promise<ProcessingResult> {
    const context: ExtractionContext = {
      documentId: metadata.id,
      municipalityId: metadata.municipalityId,
      originalFilename: metadata.originalFilename,
      mimeType: metadata.mimeType,
      blobPath
    };

    const startTime = Date.now();
    const errors: ProcessingError[] = [];
    let extractedText = '';
    let structuredContent: DocumentStructure;
    let qualityMetrics: QualityMetrics;

    try {
      // Step 1: Extract raw text based on file type
      const textResult = await this.extractText(context);
      extractedText = textResult.text;

      // Step 2: Analyze document structure
      structuredContent = await this.analyzeStructure(extractedText, context);

      // Step 3: Extract legal-specific content
      await this.extractLegalContent(structuredContent, extractedText);

      // Step 4: Calculate quality metrics
      qualityMetrics = await this.calculateQualityMetrics(
        textResult,
        structuredContent,
        metadata
      );

    } catch (error) {
      errors.push({
        stage: 'EXTRACTION',
        type: ErrorType.EXTRACTION_ERROR,
        message: error.message,
        severity: ErrorSeverity.HIGH,
        timestamp: new Date(),
        recoverable: true,
        context: { documentId: metadata.id }
      });

      // Provide fallback structure
      structuredContent = this.createFallbackStructure(extractedText);
      qualityMetrics = this.createDefaultQualityMetrics();
    }

    return {
      documentId: metadata.id,
      success: errors.length === 0,
      processingTime: Date.now() - startTime,
      extractedText,
      structuredContent,
      chunks: [], // Will be populated by chunking service
      embeddings: [], // Will be populated by embedding service
      errors,
      qualityMetrics
    };
  }

  private async extractText(context: ExtractionContext): Promise<TextExtractionResult> {
    const containerClient = this.blobService.getContainerClient(this.containerName);
    const blobClient = containerClient.getBlobClient(context.blobPath);

    switch (context.mimeType) {
      case 'application/pdf':
        return await this.extractFromPDF(blobClient, context);
      
      case 'application/vnd.openxmlformats-officedocument.wordprocessingml.document':
      case 'application/msword':
        return await this.extractFromWord(blobClient, context);
      
      case 'text/html':
        return await this.extractFromHTML(blobClient, context);
      
      case 'text/plain':
        return await this.extractFromText(blobClient, context);
      
      default:
        throw new Error(`Unsupported MIME type: ${context.mimeType}`);
    }
  }

  private async extractFromPDF(blobClient: any, context: ExtractionContext): Promise<TextExtractionResult> {
    try {
      // Use Azure Document Intelligence for PDF processing
      const downloadResponse = await blobClient.download();
      const buffer = await this.streamToBuffer(downloadResponse.readableStreamBody);

      const poller = await this.documentIntelligence.beginAnalyzeDocument(
        'prebuilt-layout',
        buffer,
        {
          features: ['ocrHighResolution'],
        }
      );

      const result = await poller.pollUntilDone();
      
      let fullText = '';
      const pages: PageInfo[] = [];
      let overallConfidence = 0;
      let totalConfidenceCount = 0;

      if (result.pages) {
        for (const page of result.pages) {
          let pageText = '';
          const pageTables: Table[] = [];
          const pageFigures: Figure[] = [];

          // Extract text from lines
          if (page.lines) {
            for (const line of page.lines) {
              pageText += line.content + '\n';
              if (line.polygon && line.polygon.length >= 4) {
                // Track confidence for quality metrics
                overallConfidence += 1; // Document Intelligence doesn't provide confidence per line
                totalConfidenceCount += 1;
              }
            }
          }

          fullText += pageText;
          
          pages.push({
            pageNumber: page.pageNumber,
            text: pageText,
            tables: pageTables,
            figures: pageFigures,
            dimensions: {
              width: page.width || 0,
              height: page.height || 0
            }
          });
        }
      }

      // Extract tables
      if (result.tables) {
        for (const table of result.tables) {
          const tableData = this.extractTableFromDocumentIntelligence(table);
          const pageNumber = table.boundingRegions?.[0]?.pageNumber || 1;
          if (pages[pageNumber - 1]) {
            pages[pageNumber - 1].tables.push(tableData);
          }
        }
      }

      // Extract figures (if available)
      if (result.figures) {
        for (const figure of result.figures) {
          const figureData = this.extractFigureFromDocumentIntelligence(figure);
          const pageNumber = figure.boundingRegions?.[0]?.pageNumber || 1;
          if (pages[pageNumber - 1]) {
            pages[pageNumber - 1].figures.push(figureData);
          }
        }
      }

      return {
        text: fullText,
        confidence: totalConfidenceCount > 0 ? overallConfidence / totalConfidenceCount : 0.9,
        metadata: {
          pages: result.pages?.length || 0,
          tables: result.tables?.length || 0,
          figures: result.figures?.length || 0
        },
        pages
      };

    } catch (error) {
      throw new Error(`PDF extraction failed: ${error.message}`);
    }
  }

  private async extractFromWord(blobClient: any, context: ExtractionContext): Promise<TextExtractionResult> {
    try {
      const downloadResponse = await blobClient.download();
      const buffer = await this.streamToBuffer(downloadResponse.readableStreamBody);

      const result = await mammoth.extractRawText({ buffer });
      
      return {
        text: result.value,
        confidence: 0.95, // Word documents typically have high extraction confidence
        metadata: {
          messages: result.messages
        }
      };

    } catch (error) {
      throw new Error(`Word document extraction failed: ${error.message}`);
    }
  }

  private async extractFromHTML(blobClient: any, context: ExtractionContext): Promise<TextExtractionResult> {
    try {
      const downloadResponse = await blobClient.download();
      const htmlContent = await this.streamToString(downloadResponse.readableStreamBody);

      const $ = cheerio.load(htmlContent);
      
      // Remove script and style elements
      $('script, style').remove();
      
      // Extract text content
      const text = $.text();
      
      // Clean up whitespace
      const cleanedText = text.replace(/\s+/g, ' ').trim();

      return {
        text: cleanedText,
        confidence: 0.99, // HTML extraction is typically very reliable
        metadata: {
          title: $('title').text() || '',
          headings: $('h1, h2, h3, h4, h5, h6').map((i, el) => $(el).text()).get()
        }
      };

    } catch (error) {
      throw new Error(`HTML extraction failed: ${error.message}`);
    }
  }

  private async extractFromText(blobClient: any, context: ExtractionContext): Promise<TextExtractionResult> {
    try {
      const downloadResponse = await blobClient.download();
      const text = await this.streamToString(downloadResponse.readableStreamBody);

      return {
        text,
        confidence: 1.0, // Text files have perfect extraction confidence
        metadata: {
          encoding: 'utf-8' // Assume UTF-8 for now
        }
      };

    } catch (error) {
      throw new Error(`Text extraction failed: ${error.message}`);
    }
  }

  private async analyzeStructure(text: string, context: ExtractionContext): Promise<DocumentStructure> {
    // Split text into lines for analysis
    const lines = text.split('\n').map(line => line.trim()).filter(line => line.length > 0);
    
    const sections = await this.extractSections(lines);
    const tables = await this.extractTablesFromText(text);
    const figures = await this.extractFiguresFromText(text);
    const crossReferences = await this.extractCrossReferences(text);
    const citations = await this.extractCitations(text);
    const glossaryTerms = await this.extractGlossaryTerms(text);

    // Determine document title
    const title = this.extractDocumentTitle(lines, context);

    return {
      title,
      sections,
      tables,
      figures,
      crossReferences,
      citations,
      glossaryTerms
    };
  }

  private async extractSections(lines: string[]): Promise<Section[]> {
    const sections: Section[] = [];
    let currentSection: Partial<Section> | null = null;
    let currentContent = '';
    let sectionCounter = 0;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const sectionMatch = this.detectSectionHeader(line, i);

      if (sectionMatch) {
        // Save previous section if exists
        if (currentSection) {
          sections.push({
            ...currentSection,
            content: currentContent.trim(),
            subsections: []
          } as Section);
        }

        // Start new section
        currentSection = {
          id: `section-${++sectionCounter}`,
          title: sectionMatch.title,
          level: sectionMatch.level,
          pageNumbers: [Math.floor(i / 50) + 1], // Rough page estimation
          position: {
            startIndex: i,
            endIndex: i
          }
        };
        currentContent = '';
      } else if (currentSection) {
        currentContent += line + '\n';
      }
    }

    // Add final section
    if (currentSection) {
      sections.push({
        ...currentSection,
        content: currentContent.trim(),
        subsections: []
      } as Section);
    }

    // Organize sections into hierarchy
    return this.organizeSectionHierarchy(sections);
  }

  private detectSectionHeader(line: string, lineIndex: number): { title: string; level: number } | null {
    // Pattern 1: Numbered sections (1., 2., 1.1., etc.)
    const numberedMatch = line.match(/^(\d+(?:\.\d+)*)\.\s+(.+)$/);
    if (numberedMatch) {
      const level = numberedMatch[1].split('.').length;
      return { title: numberedMatch[2], level };
    }

    // Pattern 2: Letter sections (A., B., a., b., etc.)
    const letterMatch = line.match(/^([A-Za-z])\.\s+(.+)$/);
    if (letterMatch) {
      const isUpperCase = letterMatch[1] === letterMatch[1].toUpperCase();
      return { title: letterMatch[2], level: isUpperCase ? 1 : 2 };
    }

    // Pattern 3: Roman numerals (I., II., i., ii., etc.)
    const romanMatch = line.match(/^([IVX]+|[ivx]+)\.\s+(.+)$/i);
    if (romanMatch) {
      const isUpperCase = romanMatch[1] === romanMatch[1].toUpperCase();
      return { title: romanMatch[2], level: isUpperCase ? 1 : 2 };
    }

    // Pattern 4: All caps headers (likely section headers)
    if (line === line.toUpperCase() && line.length > 5 && line.length < 100) {
      // Check if next line exists and is not all caps
      if (lineIndex < 1000 && (!line || line !== line.toUpperCase())) {
        return { title: line, level: 1 };
      }
    }

    // Pattern 5: Lines ending with colon (potential headers)
    if (line.endsWith(':') && line.length < 100 && !line.includes('  ')) {
      return { title: line.slice(0, -1), level: 2 };
    }

    return null;
  }

  private organizeSectionHierarchy(flatSections: Section[]): Section[] {
    const hierarchicalSections: Section[] = [];
    const sectionStack: Section[] = [];

    for (const section of flatSections) {
      // Pop sections from stack until we find the right parent level
      while (sectionStack.length > 0 && sectionStack[sectionStack.length - 1].level >= section.level) {
        sectionStack.pop();
      }

      if (sectionStack.length === 0) {
        // Top-level section
        hierarchicalSections.push(section);
      } else {
        // Subsection
        const parent = sectionStack[sectionStack.length - 1];
        parent.subsections.push(section);
      }

      sectionStack.push(section);
    }

    return hierarchicalSections;
  }

  private async extractLegalContent(structure: DocumentStructure, text: string): Promise<void> {
    // This method enhances the structure with legal-specific content
    // Add legal references, regulatory citations, etc.
    
    // Extract regulatory references
    const regulatoryRefs = this.extractRegulatoryReferences(text);
    structure.citations.push(...regulatoryRefs);

    // Extract legal terms for glossary
    const legalTerms = this.extractLegalTerms(text);
    structure.glossaryTerms.push(...legalTerms);

    // Enhance cross-references with legal context
    this.enhanceCrossReferencesWithLegalContext(structure.crossReferences, text);
  }

  private extractRegulatoryReferences(text: string): Citation[] {
    const citations: Citation[] = [];
    const patterns = [
      /(?:Section|Sec\.|§)\s*(\d+(?:\.\d+)*)/gi,
      /(?:Chapter|Ch\.|Chap\.)\s*(\d+(?:\.\d+)*)/gi,
      /(?:Article|Art\.)\s*([IVXLCDM]+|\d+)/gi,
      /(?:Subsection|Subsec\.)\s*([a-z]|\d+)/gi,
    ];

    let citationId = 1;
    for (const pattern of patterns) {
      let match;
      while ((match = pattern.exec(text)) !== null) {
        citations.push({
          id: `citation-${citationId++}`,
          text: match[0],
          type: CitationType.REGULATORY,
          pageNumber: Math.floor(match.index / 2000) + 1, // Rough page estimation
          validated: false
        });
      }
    }

    return citations;
  }

  private extractLegalTerms(text: string): GlossaryTerm[] {
    // Common legal/zoning terms that should be in glossary
    const legalTerms = [
      'zoning', 'subdivision', 'variance', 'conditional use', 'special use',
      'setback', 'lot coverage', 'floor area ratio', 'density', 'overlay district',
      'buffer', 'landscaping', 'parking', 'signage', 'nonconforming use'
    ];

    const glossaryTerms: GlossaryTerm[] = [];

    for (const term of legalTerms) {
      const regex = new RegExp(`\\b${term}\\b`, 'gi');
      const matches = text.match(regex);
      
      if (matches && matches.length > 0) {
        // Try to find definition in text
        const definitionRegex = new RegExp(
          `${term}[:\\s]+(?:means|is|shall|refers to)\\s+([^.]+\\.?)`,
          'i'
        );
        const definitionMatch = text.match(definitionRegex);

        glossaryTerms.push({
          term,
          definition: definitionMatch ? definitionMatch[1].trim() : undefined,
          context: this.extractTermContext(text, term),
          frequency: matches.length,
          importance: this.calculateTermImportance(term, matches.length)
        });
      }
    }

    return glossaryTerms;
  }

  private extractTermContext(text: string, term: string): string {
    const regex = new RegExp(`[^.]*\\b${term}\\b[^.]*\\.`, 'i');
    const match = text.match(regex);
    return match ? match[0].trim() : '';
  }

  private calculateTermImportance(term: string, frequency: number): number {
    // Simple importance calculation based on term type and frequency
    const importantTerms = ['zoning', 'subdivision', 'variance', 'conditional use'];
    const baseImportance = importantTerms.includes(term.toLowerCase()) ? 0.8 : 0.5;
    const frequencyBonus = Math.min(frequency * 0.1, 0.4);
    return Math.min(baseImportance + frequencyBonus, 1.0);
  }

  // Helper methods
  private async streamToBuffer(stream: NodeJS.ReadableStream): Promise<Buffer> {
    const chunks: Buffer[] = [];
    return new Promise((resolve, reject) => {
      stream.on('data', (chunk) => chunks.push(Buffer.from(chunk)));
      stream.on('end', () => resolve(Buffer.concat(chunks)));
      stream.on('error', reject);
    });
  }

  private async streamToString(stream: NodeJS.ReadableStream): Promise<string> {
    const buffer = await this.streamToBuffer(stream);
    return buffer.toString('utf-8');
  }

  // Additional extraction methods would be implemented here...
  private async extractTablesFromText(text: string): Promise<Table[]> {
    // Implementation for table extraction from plain text
    return [];
  }

  private async extractFiguresFromText(text: string): Promise<Figure[]> {
    // Implementation for figure reference extraction
    return [];
  }

  private async extractCrossReferences(text: string): Promise<CrossReference[]> {
    // Implementation for cross-reference extraction
    return [];
  }

  private async extractCitations(text: string): Promise<Citation[]> {
    // Implementation for citation extraction
    return [];
  }

  private async extractGlossaryTerms(text: string): Promise<GlossaryTerm[]> {
    // Implementation for glossary term extraction
    return [];
  }

  private extractDocumentTitle(lines: string[], context: ExtractionContext): string {
    // Try to extract title from first few lines or filename
    for (const line of lines.slice(0, 10)) {
      if (line.length > 10 && line.length < 200 && !line.includes('  ')) {
        return line;
      }
    }
    
    // Fallback to cleaned filename
    return context.originalFilename.replace(/\.[^/.]+$/, '').replace(/[_-]/g, ' ');
  }

  private calculateQualityMetrics(
    textResult: TextExtractionResult,
    structure: DocumentStructure,
    metadata: DocumentMetadata
  ): QualityMetrics {
    return {
      textExtractionQuality: textResult.confidence,
      structurePreservation: this.calculateStructurePreservation(structure),
      ocrAccuracy: textResult.confidence < 1.0 ? textResult.confidence : undefined,
      completeness: this.calculateCompleteness(structure, textResult.text),
      consistency: this.calculateConsistency(structure),
      legalStructureScore: this.calculateLegalStructureScore(structure)
    };
  }

  private calculateStructurePreservation(structure: DocumentStructure): number {
    let score = 0.5; // Base score
    
    if (structure.sections.length > 0) score += 0.2;
    if (structure.tables.length > 0) score += 0.1;
    if (structure.crossReferences.length > 0) score += 0.1;
    if (structure.citations.length > 0) score += 0.1;
    
    return Math.min(score, 1.0);
  }

  private calculateCompleteness(structure: DocumentStructure, text: string): number {
    const textLength = text.length;
    const structuredContentLength = structure.sections.reduce((acc, s) => acc + s.content.length, 0);
    
    return structuredContentLength > 0 ? Math.min(structuredContentLength / textLength, 1.0) : 0.5;
  }

  private calculateConsistency(structure: DocumentStructure): number {
    // Check for consistent section numbering, citation formats, etc.
    let score = 0.8; // Base score assuming good consistency
    
    // Add consistency checks here
    
    return score;
  }

  private calculateLegalStructureScore(structure: DocumentStructure): number {
    let score = 0.0;
    
    // Check for typical legal document structure
    if (structure.sections.some(s => s.title.toLowerCase().includes('definitions'))) score += 0.2;
    if (structure.citations.length > 0) score += 0.3;
    if (structure.crossReferences.length > 0) score += 0.2;
    if (structure.sections.some(s => s.level > 1)) score += 0.3; // Has subsections
    
    return score;
  }

  private createFallbackStructure(text: string): DocumentStructure {
    return {
      title: 'Untitled Document',
      sections: [{
        id: 'section-1',
        title: 'Content',
        level: 1,
        content: text,
        subsections: [],
        pageNumbers: [1],
        position: { startIndex: 0, endIndex: text.length }
      }],
      tables: [],
      figures: [],
      crossReferences: [],
      citations: [],
      glossaryTerms: []
    };
  }

  private createDefaultQualityMetrics(): QualityMetrics {
    return {
      textExtractionQuality: 0.0,
      structurePreservation: 0.0,
      completeness: 0.0,
      consistency: 0.0,
      legalStructureScore: 0.0
    };
  }

  private extractTableFromDocumentIntelligence(table: any): Table {
    // Convert Document Intelligence table to our Table format
    const headers: string[] = [];
    const rows: string[][] = [];

    // This is a simplified implementation
    // In practice, you'd need to properly parse the table structure from Document Intelligence
    
    return {
      id: `table-${Date.now()}`,
      headers,
      rows,
      pageNumber: table.boundingRegions?.[0]?.pageNumber || 1,
      position: {
        page: table.boundingRegions?.[0]?.pageNumber || 1
      }
    };
  }

  private extractFigureFromDocumentIntelligence(figure: any): Figure {
    return {
      id: `figure-${Date.now()}`,
      type: FigureType.IMAGE,
      pageNumber: figure.boundingRegions?.[0]?.pageNumber || 1,
      position: {
        page: figure.boundingRegions?.[0]?.pageNumber || 1
      }
    };
  }

  private enhanceCrossReferencesWithLegalContext(crossReferences: CrossReference[], text: string): void {
    // Enhance cross-references with legal context
    // This would analyze the surrounding text to determine the type of reference
  }
}