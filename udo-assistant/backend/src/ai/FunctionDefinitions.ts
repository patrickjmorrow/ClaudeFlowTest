/**
 * Function calling definitions for OpenAI Assistant integration
 */

import { FunctionDefinition } from '../types/assistant.types';

export class FunctionDefinitions {
  /**
   * Search documents function for semantic search across municipal documents
   */
  static searchDocuments(): FunctionDefinition {
    return {
      name: 'search_documents',
      description: 'Search across all municipal documents using semantic search. Use this for general queries about regulations, procedures, or policies.',
      parameters: {
        type: 'object',
        properties: {
          query: {
            type: 'string',
            description: 'The search query using natural language. Be specific about what you are looking for.'
          },
          documentTypes: {
            type: 'array',
            description: 'Optional filter for specific document types',
            items: {
              type: 'string',
              description: 'Document type to filter by'
            }
          },
          maxResults: {
            type: 'number',
            description: 'Maximum number of results to return (default: 10, max: 50)'
          },
          minScore: {
            type: 'number',
            description: 'Minimum relevance score threshold (0-1, default: 0.7)'
          }
        },
        required: ['query']
      }
    };
  }

  /**
   * Get specific document section function
   */
  static getDocumentSection(): FunctionDefinition {
    return {
      name: 'get_document_section',
      description: 'Retrieve specific sections or chapters from municipal documents when you know the exact document and section.',
      parameters: {
        type: 'object',
        properties: {
          documentId: {
            type: 'string',
            description: 'The unique identifier of the document'
          },
          sectionId: {
            type: 'string',
            description: 'The section, chapter, or article identifier (e.g., "Chapter 5", "Section 12.3", "Article IV")'
          },
          includeSubsections: {
            type: 'boolean',
            description: 'Whether to include all subsections under the specified section (default: false)'
          },
          format: {
            type: 'string',
            description: 'Response format: "text" for plain text, "structured" for hierarchical format',
            enum: ['text', 'structured']
          }
        },
        required: ['documentId', 'sectionId']
      }
    };
  }

  /**
   * Find cross-references function for related regulations
   */
  static findCrossReferences(): FunctionDefinition {
    return {
      name: 'find_cross_references',
      description: 'Find related regulations, codes, and documents that reference or are related to a specific topic or regulation.',
      parameters: {
        type: 'object',
        properties: {
          sourceDocument: {
            type: 'string',
            description: 'The source document ID or name'
          },
          sourceSection: {
            type: 'string',
            description: 'The specific section or regulation number'
          },
          referenceType: {
            type: 'string',
            description: 'Type of cross-reference to find',
            enum: ['cited_by', 'cites', 'related_topic', 'superseded_by', 'supersedes', 'all']
          },
          includeAmendments: {
            type: 'boolean',
            description: 'Whether to include amendments and revisions (default: true)'
          }
        },
        required: ['sourceDocument']
      }
    };
  }

  /**
   * Get permit requirements function
   */
  static getPermitRequirements(): FunctionDefinition {
    return {
      name: 'get_permit_requirements',
      description: 'Look up specific permit and approval requirements for various activities, construction, or business operations.',
      parameters: {
        type: 'object',
        properties: {
          permitType: {
            type: 'string',
            description: 'Type of permit or approval needed',
            enum: [
              'building',
              'zoning',
              'business_license',
              'special_use',
              'variance',
              'subdivision',
              'site_plan',
              'sign',
              'demolition',
              'occupancy',
              'other'
            ]
          },
          activityType: {
            type: 'string',
            description: 'Specific activity or project type (e.g., "residential addition", "restaurant", "home business")'
          },
          propertyDetails: {
            type: 'object',
            description: 'Optional property details for more specific requirements',
            properties: {
              zoneDistrict: {
                type: 'string',
                description: 'Zoning district if known'
              },
              propertySize: {
                type: 'string',
                description: 'Property size or dimensions'
              },
              currentUse: {
                type: 'string',
                description: 'Current use of the property'
              }
            }
          },
          includeTimeline: {
            type: 'boolean',
            description: 'Whether to include typical processing timelines (default: true)'
          },
          includeFees: {
            type: 'boolean',
            description: 'Whether to include fee information (default: true)'
          }
        },
        required: ['activityType']
      }
    };
  }

  /**
   * Search zoning information function
   */
  static searchZoning(): FunctionDefinition {
    return {
      name: 'search_zoning',
      description: 'Search for zoning regulations, district information, and land use requirements.',
      parameters: {
        type: 'object',
        properties: {
          address: {
            type: 'string',
            description: 'Property address to look up zoning information'
          },
          zoneDistrict: {
            type: 'string',
            description: 'Specific zoning district code (e.g., "R1", "C2", "M1")'
          },
          landUse: {
            type: 'string',
            description: 'Intended land use or activity'
          },
          searchType: {
            type: 'string',
            description: 'Type of zoning information to retrieve',
            enum: ['district_rules', 'permitted_uses', 'dimensional_standards', 'special_requirements', 'all']
          }
        },
        required: []
      }
    };
  }

  /**
   * Get meeting information function
   */
  static getMeetingInfo(): FunctionDefinition {
    return {
      name: 'get_meeting_info',
      description: 'Retrieve information about municipal meetings, agendas, minutes, and decisions.',
      parameters: {
        type: 'object',
        properties: {
          meetingType: {
            type: 'string',
            description: 'Type of meeting to search',
            enum: ['council', 'planning', 'zoning', 'committee', 'public_hearing', 'all']
          },
          dateRange: {
            type: 'object',
            description: 'Date range for meeting search',
            properties: {
              startDate: {
                type: 'string',
                description: 'Start date in YYYY-MM-DD format'
              },
              endDate: {
                type: 'string',
                description: 'End date in YYYY-MM-DD format'
              }
            }
          },
          searchTopic: {
            type: 'string',
            description: 'Topic or keyword to search for in agendas and minutes'
          },
          includeUpcoming: {
            type: 'boolean',
            description: 'Whether to include upcoming meetings (default: false)'
          }
        },
        required: []
      }
    };
  }

  /**
   * Get contact information function
   */
  static getContactInfo(): FunctionDefinition {
    return {
      name: 'get_contact_info',
      description: 'Retrieve contact information for municipal departments, staff, and services.',
      parameters: {
        type: 'object',
        properties: {
          department: {
            type: 'string',
            description: 'Municipal department name',
            enum: [
              'administration',
              'building',
              'planning',
              'zoning',
              'public_works',
              'police',
              'fire',
              'utilities',
              'finance',
              'clerk',
              'legal',
              'other'
            ]
          },
          serviceType: {
            type: 'string',
            description: 'Specific service or function needed'
          },
          contactType: {
            type: 'string',
            description: 'Type of contact information needed',
            enum: ['phone', 'email', 'address', 'hours', 'all']
          },
          urgency: {
            type: 'string',
            description: 'Urgency level for emergency contacts',
            enum: ['routine', 'urgent', 'emergency']
          }
        },
        required: []
      }
    };
  }

  /**
   * Search ordinances function
   */
  static searchOrdinances(): FunctionDefinition {
    return {
      name: 'search_ordinances',
      description: 'Search municipal ordinances and local laws by topic, number, or keyword.',
      parameters: {
        type: 'object',
        properties: {
          searchQuery: {
            type: 'string',
            description: 'Search query for ordinance content'
          },
          ordinanceNumber: {
            type: 'string',
            description: 'Specific ordinance number if known'
          },
          category: {
            type: 'string',
            description: 'Ordinance category',
            enum: [
              'zoning',
              'building',
              'business',
              'traffic',
              'public_safety',
              'environmental',
              'nuisance',
              'licensing',
              'taxation',
              'other'
            ]
          },
          status: {
            type: 'string',
            description: 'Ordinance status',
            enum: ['active', 'repealed', 'amended', 'all']
          },
          dateRange: {
            type: 'object',
            description: 'Date range for ordinance adoption',
            properties: {
              startDate: {
                type: 'string',
                description: 'Start date in YYYY-MM-DD format'
              },
              endDate: {
                type: 'string',
                description: 'End date in YYYY-MM-DD format'
              }
            }
          }
        },
        required: []
      }
    };
  }

  /**
   * Get all function definitions for assistant configuration
   */
  static getAllFunctions(): FunctionDefinition[] {
    return [
      this.searchDocuments(),
      this.getDocumentSection(),
      this.findCrossReferences(),
      this.getPermitRequirements(),
      this.searchZoning(),
      this.getMeetingInfo(),
      this.getContactInfo(),
      this.searchOrdinances()
    ];
  }

  /**
   * Get functions by assistant type
   */
  static getFunctionsByType(assistantType: string): FunctionDefinition[] {
    const baseFunctions = [
      this.searchDocuments(),
      this.getDocumentSection(),
      this.getContactInfo()
    ];

    switch (assistantType) {
      case 'citizen':
        return [
          ...baseFunctions,
          this.getPermitRequirements(),
          this.getMeetingInfo(),
          this.searchOrdinances()
        ];

      case 'professional':
        return [
          ...baseFunctions,
          this.getPermitRequirements(),
          this.searchZoning(),
          this.findCrossReferences(),
          this.searchOrdinances()
        ];

      case 'staff':
        return this.getAllFunctions();

      case 'developer':
        return [
          ...baseFunctions,
          this.searchZoning(),
          this.getPermitRequirements(),
          this.findCrossReferences(),
          this.getMeetingInfo(),
          this.searchOrdinances()
        ];

      default:
        return baseFunctions;
    }
  }
}