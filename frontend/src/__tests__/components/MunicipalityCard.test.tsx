import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import { MunicipalityCard } from '../../components/municipality/MunicipalityCard';
import { mockMunicipality } from '../App.test';

const renderWithRouter = (component: React.ReactElement) => {
  return render(component, { wrapper: BrowserRouter });
};

describe('MunicipalityCard', () => {
  const defaultProps = {
    municipality: mockMunicipality,
    onSelect: jest.fn(),
    onBookmark: jest.fn(),
    isBookmarked: false,
    showActions: true,
    variant: 'default' as const,
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('renders municipality information correctly', () => {
    renderWithRouter(<MunicipalityCard {...defaultProps} />);

    expect(screen.getByText('Test City')).toBeInTheDocument();
    expect(screen.getByText('NC')).toBeInTheDocument();
    expect(screen.getByText('Test municipality description')).toBeInTheDocument();
    expect(screen.getByText('100K people')).toBeInTheDocument();
    expect(screen.getByText('10 docs')).toBeInTheDocument();
  });

  test('calls onSelect when card is clicked', () => {
    renderWithRouter(<MunicipalityCard {...defaultProps} />);

    const card = screen.getByRole('button');
    fireEvent.click(card);

    expect(defaultProps.onSelect).toHaveBeenCalledWith(mockMunicipality);
  });

  test('renders bookmark icon correctly based on bookmark state', () => {
    const { rerender } = renderWithRouter(<MunicipalityCard {...defaultProps} />);

    // Should show outline bookmark when not bookmarked
    expect(screen.getByLabelText(/bookmark municipality/i)).toBeInTheDocument();

    // Should show filled bookmark when bookmarked
    rerender(
      <BrowserRouter>
        <MunicipalityCard {...defaultProps} isBookmarked={true} />
      </BrowserRouter>
    );

    expect(screen.getByLabelText(/remove bookmark/i)).toBeInTheDocument();
  });

  test('calls onBookmark when bookmark button is clicked', () => {
    renderWithRouter(<MunicipalityCard {...defaultProps} />);

    const bookmarkButton = screen.getByLabelText(/bookmark municipality/i);
    fireEvent.click(bookmarkButton);

    expect(defaultProps.onBookmark).toHaveBeenCalledWith(mockMunicipality, true);
  });

  test('renders compact variant correctly', () => {
    renderWithRouter(
      <MunicipalityCard {...defaultProps} variant="compact" />
    );

    // In compact mode, description should not be visible
    expect(screen.queryByText('Test municipality description')).not.toBeInTheDocument();
    
    // But municipality name should still be visible
    expect(screen.getByText('Test City')).toBeInTheDocument();
  });

  test('hides actions when showActions is false', () => {
    renderWithRouter(
      <MunicipalityCard {...defaultProps} showActions={false} />
    );

    expect(screen.queryByText('AI Assistant')).not.toBeInTheDocument();
    expect(screen.queryByText('Search Documents')).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/bookmark municipality/i)).not.toBeInTheDocument();
  });

  test('displays document types correctly', () => {
    renderWithRouter(<MunicipalityCard {...defaultProps} />);

    expect(screen.getByText('udo')).toBeInTheDocument();
    expect(screen.getByText('zoning')).toBeInTheDocument();
  });

  test('handles missing optional data gracefully', () => {
    const municipalityWithoutOptionalData = {
      ...mockMunicipality,
      description: '',
      logoUrl: '',
      coverImageUrl: '',
      website: undefined,
    };

    renderWithRouter(
      <MunicipalityCard
        {...defaultProps}
        municipality={municipalityWithoutOptionalData}
      />
    );

    // Should still render without crashing
    expect(screen.getByText('Test City')).toBeInTheDocument();
  });

  test('formats population numbers correctly', () => {
    const municipalityWithLargePopulation = {
      ...mockMunicipality,
      population: 1500000,
    };

    renderWithRouter(
      <MunicipalityCard
        {...defaultProps}
        municipality={municipalityWithLargePopulation}
      />
    );

    expect(screen.getByText('1.5M people')).toBeInTheDocument();
  });
});