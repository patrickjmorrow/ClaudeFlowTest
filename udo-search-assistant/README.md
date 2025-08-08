# UDO Search Assistant

A comprehensive search assistant for UDO (Unidentified Drone Objects) data, featuring real-time search capabilities, advanced filtering, and Azure cloud integration.

## Project Structure

```
udo-search-assistant/
├── frontend/                 # React TypeScript web application
├── backend/                  # Node.js API server
├── infrastructure/           # Azure Bicep deployment templates  
├── docs/                    # Project documentation
├── scripts/                 # Build and deployment scripts
└── tests/                   # Cross-component testing suite
```

## Quick Start

1. **Development Environment Setup**
   ```bash
   # Install dependencies
   npm run install:all
   
   # Start development servers
   npm run dev
   ```

2. **Testing**
   ```bash
   # Run all tests
   npm run test
   
   # Run specific test suites
   npm run test:unit
   npm run test:integration
   npm run test:e2e
   ```

3. **Deployment**
   ```bash
   # Deploy to Azure
   npm run deploy:azure
   ```

## Development Workflow

This project follows a structured development approach with:
- TypeScript for type safety
- ESLint/Prettier for code formatting
- Jest for testing
- Conventional commits
- Modular component architecture

## Documentation

- [Architecture Overview](./docs/architecture/README.md)
- [API Documentation](./docs/api/README.md)
- [Development Guide](./docs/development/README.md)
- [Deployment Guide](./docs/deployment/README.md)

## Contributing

Please read [CONTRIBUTING.md](./CONTRIBUTING.md) for details on our code of conduct and development process.

## License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.