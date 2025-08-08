# UDO Search Assistant - Frontend

React TypeScript application for the UDO Search Assistant, providing an intuitive interface for searching and analyzing UDO (Unidentified Drone Objects) data.

## Features

- **Advanced Search Interface**: Multi-criteria search with real-time suggestions
- **Interactive Data Visualization**: Charts and maps for data analysis
- **Real-time Updates**: Live data updates via WebSocket connections
- **Responsive Design**: Mobile-first design with desktop optimization
- **Accessibility**: WCAG 2.1 AA compliant interface

## Technology Stack

- **React 18** with TypeScript for type safety
- **Vite** for fast development and building
- **Tailwind CSS** for styling with custom design system
- **Zustand** for state management
- **React Query** for server state management
- **React Router** for client-side routing
- **Lucide React** for icons

## Project Structure

```
src/
├── components/          # Reusable UI components
│   ├── common/         # Generic components (Button, Input, Modal)
│   ├── search/         # Search-specific components
│   ├── data/           # Data visualization components
│   └── forms/          # Form components
├── pages/              # Route-level page components
├── services/           # API communication layer
├── utils/              # Helper functions and utilities
├── types/              # TypeScript type definitions
├── assets/             # Static assets (images, icons)
└── styles/             # Global styles and Tailwind config
```

## Getting Started

### Prerequisites
- Node.js 18+
- npm 9+

### Installation
```bash
cd frontend
npm install
```

### Development
```bash
npm run dev          # Start development server
npm run build        # Build for production
npm run preview      # Preview production build
```

### Testing
```bash
npm run test         # Run tests
npm run test:watch   # Run tests in watch mode
npm run test:coverage # Run tests with coverage
```

### Code Quality
```bash
npm run lint         # Run ESLint
npm run lint:fix     # Fix ESLint errors
npm run format       # Format code with Prettier
npm run typecheck    # Run TypeScript checks
```

## Component Architecture

### Design System

The application uses a custom design system built on Tailwind CSS:

- **Colors**: Semantic color palette for UDO data representation
- **Typography**: Readable font scales with proper hierarchy
- **Spacing**: Consistent spacing system using Tailwind's scale
- **Components**: Reusable UI components with variant support

### State Management

- **Global State**: Zustand for application-wide state (user, settings)
- **Server State**: React Query for API data management
- **Local State**: React hooks for component-specific state

### API Integration

```typescript
// Example API service
import { useQuery } from '@tanstack/react-query';
import { searchUDOData } from '../services/api';

export const useUDOSearch = (query: SearchQuery) => {
  return useQuery({
    queryKey: ['udo-search', query],
    queryFn: () => searchUDOData(query),
    enabled: !!query.term,
  });
};
```

## Key Components

### Search Interface
- `SearchBar`: Main search input with autocomplete
- `SearchFilters`: Advanced filtering options
- `SearchResults`: Paginated results display
- `SearchSuggestions`: Real-time search suggestions

### Data Visualization
- `DataChart`: Interactive charts for data analysis
- `DataMap`: Geographic visualization of UDO events
- `DataTable`: Sortable and filterable data tables
- `DataExport`: Data export functionality

### User Interface
- `Navigation`: Main application navigation
- `Layout`: Page layout wrapper
- `Modal`: Reusable modal component
- `Toast`: Notification system

## Styling Guidelines

### Tailwind CSS Usage
```tsx
// Use semantic class names
<button className="btn btn-primary">
  Search
</button>

// Custom component variants
<Button variant="primary" size="large">
  Search UDO Data
</Button>
```

### Responsive Design
- Mobile-first approach
- Breakpoints: `sm` (640px), `md` (768px), `lg` (1024px), `xl` (1280px)
- Touch-friendly interface elements
- Optimized for various screen sizes

### Dark Mode Support
- System preference detection
- Manual toggle option
- Consistent color schemes
- Proper contrast ratios

## Performance Optimization

### Code Splitting
```tsx
// Lazy load route components
const SearchPage = lazy(() => import('../pages/SearchPage'));
const AnalyticsPage = lazy(() => import('../pages/AnalyticsPage'));
```

### Image Optimization
- WebP format with fallbacks
- Lazy loading for images
- Responsive image sizes
- CDN integration for static assets

### Bundle Optimization
- Tree shaking for unused code
- Dynamic imports for large libraries
- Webpack bundle analysis
- Gzip compression

## Testing Strategy

### Unit Tests
```tsx
// Component testing example
import { render, screen } from '@testing-library/react';
import { SearchBar } from './SearchBar';

test('renders search input', () => {
  render(<SearchBar />);
  expect(screen.getByPlaceholderText(/search udo data/i)).toBeInTheDocument();
});
```

### Integration Tests
- API integration testing
- User workflow testing
- Cross-component interaction testing

### E2E Tests
- Critical user journeys
- Search functionality testing
- Data export workflows

## Accessibility

### WCAG Compliance
- Keyboard navigation support
- Screen reader compatibility
- Color contrast compliance
- Focus management
- ARIA labels and descriptions

### Implementation
```tsx
// Accessible form example
<label htmlFor="search-input" className="sr-only">
  Search UDO data
</label>
<input
  id="search-input"
  type="search"
  aria-describedby="search-help"
  placeholder="Search UDO data..."
/>
<div id="search-help" className="sr-only">
  Enter keywords to search UDO database
</div>
```

## Deployment

### Build Process
```bash
npm run build        # Creates optimized production build
npm run preview      # Test production build locally
```

### Environment Configuration
```typescript
// Environment variables
const config = {
  apiUrl: import.meta.env.VITE_API_URL,
  enableAnalytics: import.meta.env.VITE_ENABLE_ANALYTICS === 'true',
  version: import.meta.env.VITE_APP_VERSION,
};
```

### Static Hosting
- Optimized for CDN deployment
- Proper caching headers
- Gzip compression
- Service worker for offline support

## Contributing

1. Follow the established component patterns
2. Write tests for new components
3. Update Storybook stories for UI components
4. Ensure accessibility compliance
5. Follow the coding standards outlined in CONTRIBUTING.md

## Browser Support

- Chrome (latest 2 versions)
- Firefox (latest 2 versions)
- Safari (latest 2 versions)
- Edge (latest 2 versions)
- Mobile browsers (iOS Safari, Chrome Mobile)

## Performance Metrics

- First Contentful Paint: < 1.5s
- Largest Contentful Paint: < 2.5s
- Cumulative Layout Shift: < 0.1
- First Input Delay: < 100ms