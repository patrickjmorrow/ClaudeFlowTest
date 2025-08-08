# UDO & Design Manual Assistant - Frontend

A modern React frontend application for the UDO (Unified Development Ordinance) and Design Manual Assistant. This application provides a comprehensive interface for searching, viewing, and interacting with municipal development documents through an AI-powered assistant.

## Features

### Core Functionality
- **Municipality Selection**: Browse and select from available municipalities
- **Advanced Document Search**: Full-text search with filters and faceted search
- **AI Chat Assistant**: Conversational interface for document queries
- **Document Viewer**: PDF viewing with highlighting and annotations
- **User Dashboard**: Personal dashboard with search history and bookmarks
- **Admin Panel**: Administrative interface for content management

### Technical Features
- **Responsive Design**: Mobile-first approach with desktop optimization
- **Dark/Light Theme**: System-aware theme switching
- **Accessibility**: WCAG 2.1 AA compliant
- **PWA Ready**: Progressive Web App capabilities
- **TypeScript**: Full type safety throughout the application
- **Performance Optimized**: Code splitting, lazy loading, and caching

## Technology Stack

- **React 18** with TypeScript
- **Material-UI (MUI)** for component library and theming
- **React Router** for navigation
- **React Query** for data fetching and caching
- **Azure MSAL** for authentication
- **Context API** for state management
- **React PDF** for document viewing
- **Jest & Testing Library** for testing

## Getting Started

### Prerequisites

- Node.js (v16 or higher)
- npm or yarn
- Azure AD B2C tenant (for authentication)

### Installation

1. Clone the repository:
```bash
git clone <repository-url>
cd frontend
```

2. Install dependencies:
```bash
npm install
```

3. Create environment file:
```bash
cp .env.example .env.local
```

4. Configure environment variables in `.env.local`:
```env
REACT_APP_MSAL_CLIENT_ID=your-azure-ad-client-id
REACT_APP_MSAL_AUTHORITY=https://your-tenant.b2clogin.com/your-tenant.onmicrosoft.com/B2C_1_your-policy
REACT_APP_API_BASE_URL=http://localhost:5000/api
```

5. Start the development server:
```bash
npm start
```

The application will be available at `http://localhost:3000`.

### Building for Production

```bash
npm run build
```

This creates a `build` folder with optimized production files.

## Project Structure

```
src/
├── components/           # Reusable React components
│   ├── layout/          # Layout components (Header, Sidebar)
│   ├── municipality/    # Municipality-related components
│   ├── search/          # Search interface components
│   ├── chat/           # Chat interface components
│   ├── document/       # Document viewer components
│   ├── admin/          # Admin panel components
│   └── common/         # Common/shared components
├── pages/              # Page components
├── contexts/           # React contexts (Auth, Theme)
├── hooks/              # Custom React hooks
├── services/           # API service layer
├── types/              # TypeScript type definitions
├── utils/              # Utility functions
├── __tests__/          # Test files
└── App.tsx             # Main app component
```

## Component Architecture

### Layout System
- **Layout**: Main layout wrapper with header, sidebar, and content area
- **AppHeader**: Application header with navigation and user controls
- **Sidebar**: Navigation sidebar with role-based menu items

### Municipality Components
- **MunicipalityGrid**: Grid/list view of municipalities with filtering
- **MunicipalityCard**: Individual municipality display card
- **MunicipalityListItem**: List view item for municipalities

### Search Components
- **SearchInterface**: Main search page with filters and results
- **SearchResults**: Search results display with pagination
- **SavedSearches**: Search history and saved searches management

### Common Components
- **LoadingSpinner**: Loading states and skeleton loaders
- **ErrorBoundary**: Error handling and fallback UI

## State Management

The application uses a combination of:

- **React Context**: Global state (authentication, theme)
- **React Query**: Server state management and caching
- **Local State**: Component-specific state with useState/useReducer

### Authentication Context
Manages user authentication state, Azure MSAL integration, and role-based access control.

### Theme Context
Handles theme switching (light/dark/system) and MUI theme configuration.

## Authentication & Authorization

The application integrates with Azure AD B2C for authentication:

- **Role-based Access**: Support for citizen, professional, and admin roles
- **Protected Routes**: Automatic route protection based on authentication status
- **Token Management**: Automatic token refresh and management

## Responsive Design

- **Mobile-first approach**: Optimized for mobile devices
- **Breakpoint system**: Using MUI's breakpoint system
- **Adaptive layouts**: Components adapt to screen size
- **Touch-friendly**: Optimized for touch interactions

## Performance Optimization

- **Code Splitting**: Automatic route-based code splitting
- **Lazy Loading**: Components and routes loaded on demand
- **Image Optimization**: Optimized image loading and caching
- **Virtual Scrolling**: For large lists and search results
- **Service Worker**: Offline capabilities and caching

## Testing

The application includes comprehensive testing:

```bash
# Run all tests
npm test

# Run tests with coverage
npm test -- --coverage

# Run tests in watch mode
npm test -- --watch
```

### Testing Strategy
- **Unit Tests**: Individual component testing
- **Integration Tests**: Component interaction testing
- **Accessibility Tests**: WCAG compliance testing
- **Visual Regression**: Component visual consistency

## Accessibility

The application follows WCAG 2.1 AA guidelines:

- **Keyboard Navigation**: Full keyboard accessibility
- **Screen Reader Support**: Proper ARIA labels and semantic HTML
- **Color Contrast**: Sufficient contrast ratios
- **Focus Management**: Logical focus flow
- **Alternative Text**: Images and icons have appropriate alt text

## Browser Support

- Chrome (latest)
- Firefox (latest)
- Safari (latest)
- Edge (latest)
- Mobile browsers (iOS Safari, Chrome Mobile)

## Development Guidelines

### Code Style
- Use TypeScript for all new code
- Follow the configured ESLint and Prettier rules
- Use functional components with hooks
- Implement proper error boundaries
- Write meaningful commit messages

### Component Guidelines
- Keep components focused and single-purpose
- Use proper TypeScript typing
- Implement loading and error states
- Follow accessibility best practices
- Write tests for new components

### Performance Guidelines
- Use React.memo for expensive components
- Implement code splitting for large features
- Optimize bundle size with tree shaking
- Use efficient list rendering techniques

## API Integration

The frontend communicates with the backend API:

- **Base URL**: Configured via environment variables
- **Authentication**: Bearer token authentication
- **Error Handling**: Centralized error handling
- **Caching**: React Query for intelligent caching

## Deployment

### Environment Configuration
Different environments require different configurations:

- **Development**: Local development with hot reloading
- **Staging**: Pre-production testing environment
- **Production**: Optimized production build

### Build Process
1. Environment-specific configuration
2. TypeScript compilation
3. Bundle optimization
4. Asset optimization
5. Service worker generation

## Contributing

1. Create a feature branch
2. Make your changes
3. Add tests for new functionality
4. Run linting and tests
5. Submit a pull request

## Troubleshooting

### Common Issues

**Build Errors**
- Check Node.js version compatibility
- Clear node_modules and reinstall dependencies
- Verify environment variable configuration

**Authentication Issues**
- Verify Azure AD B2C configuration
- Check redirect URLs and client ID
- Ensure proper scopes are configured

**Performance Issues**
- Use React DevTools Profiler
- Check bundle analyzer for large dependencies
- Verify proper memoization usage

## License

This project is licensed under the MIT License - see the LICENSE file for details.