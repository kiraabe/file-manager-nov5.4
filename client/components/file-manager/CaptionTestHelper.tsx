import React from 'react';
import { SharedFileItem } from '@shared/api';

// Test data for verifying caption display functionality
export const testSharedFileWithCaption: SharedFileItem = {
  id: 'test-file-123',
  name: 'Important Document.pdf',
  type: 'file',
  size: 2048576, // 2MB
  modifiedAt: new Date('2024-01-15T10:30:00Z'),
  sharedAt: new Date('2024-01-15T11:00:00Z'),
  sharedBy: 'John Smith',
  caption: 'Please review this document for the upcoming meeting. Your feedback is needed by Friday.',
  message: '', // Empty to test caption fallback
  path: '/documents/important-document.pdf',
  mimeType: 'application/pdf'
};

export const testSharedFileWithMessage: SharedFileItem = {
  id: 'test-file-456',
  name: 'Budget Report 2024.xlsx',
  type: 'file', 
  size: 1024000, // 1MB
  modifiedAt: new Date('2024-01-16T14:20:00Z'),
  sharedAt: new Date('2024-01-16T15:00:00Z'),
  sharedBy: 'Sarah Johnson',
  caption: '', // Empty to test message fallback
  message: 'Here is the updated budget report. Note the changes in Q4 projections highlighted in yellow.',
  path: '/reports/budget-2024.xlsx',
  mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
};

export const testSharedFileWithLongCaption: SharedFileItem = {
  id: 'test-file-789',
  name: 'Project Proposal.docx',
  type: 'file',
  size: 512000, // 512KB
  modifiedAt: new Date('2024-01-17T09:15:00Z'),
  sharedAt: new Date('2024-01-17T09:45:00Z'),
  sharedBy: 'Michael Chen',
  caption: 'This is a very long caption that should test the truncation functionality in the grid view. It contains multiple sentences and should demonstrate how the caption display handles overflow text. The full text should be visible in the tooltip and the detail view should show everything without truncation.',
  message: '',
  path: '/projects/proposal.docx',
  mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
};

// Helper component to test caption display
export const CaptionDisplayTestHelper: React.FC = () => {
  return (
    <div className="p-4 space-y-4 bg-muted/20 rounded-lg border border-dashed">
      <h3 className="font-semibold text-lg">Caption Display Test Cases</h3>
      <div className="grid gap-4">
        <div className="p-3 bg-blue-50 dark:bg-blue-950/20 rounded border">
          <h4 className="font-medium mb-2">Test Case 1: Caption Property</h4>
          <p className="text-sm text-muted-foreground">
            File: {testSharedFileWithCaption.name}<br/>
            Caption: "{testSharedFileWithCaption.caption}"
          </p>
        </div>
        
        <div className="p-3 bg-amber-50 dark:bg-amber-950/20 rounded border">
          <h4 className="font-medium mb-2">Test Case 2: Message Property</h4>
          <p className="text-sm text-muted-foreground">
            File: {testSharedFileWithMessage.name}<br/>
            Message: "{testSharedFileWithMessage.message}"
          </p>
        </div>
        
        <div className="p-3 bg-green-50 dark:bg-green-950/20 rounded border">
          <h4 className="font-medium mb-2">Test Case 3: Long Caption (Truncation)</h4>
          <p className="text-sm text-muted-foreground">
            File: {testSharedFileWithLongCaption.name}<br/>
            Caption: "{testSharedFileWithLongCaption.caption?.substring(0, 50)}..."
          </p>
        </div>
      </div>
      
      <div className="mt-4 p-3 bg-card border rounded">
        <h4 className="font-medium mb-2">Expected Behavior:</h4>
        <ul className="text-sm space-y-1 text-muted-foreground list-disc list-inside">
          <li><strong>Grid View:</strong> Captions appear in blue message boxes with user icon and "Message from sender:" label</li>
          <li><strong>Detail View:</strong> Captions appear in prominent amber-gradient panels with enhanced styling</li>
          <li><strong>Truncation:</strong> Long captions are truncated in grid view but show full text on hover and in detail view</li>
          <li><strong>Fallback:</strong> Shows item.caption || item.message with preference for caption</li>
          <li><strong>Visual Enhancement:</strong> Gradient backgrounds, icons, borders, and proper typography for clarity</li>
        </ul>
      </div>
    </div>
  );
};
