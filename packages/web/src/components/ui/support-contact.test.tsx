import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { ContactUs } from './support-contact'

describe('ContactUs', () => {
  it('renders a mailto link when a support email is configured', () => {
    render(<p>Please contact <ContactUs email="help@example.org" />.</p>)
    const link = screen.getByRole('link', { name: 'help@example.org' })
    expect(link).toHaveAttribute('href', 'mailto:help@example.org')
    expect(link.closest('p')).toHaveTextContent('Please contact us at help@example.org.')
  })

  it('renders no link or address when no support email is configured', () => {
    const { container } = render(<p>Please contact <ContactUs email={null} />.</p>)
    expect(screen.queryByRole('link')).toBeNull()
    expect(container).toHaveTextContent('Please contact the Mukwano team.')
  })
})
