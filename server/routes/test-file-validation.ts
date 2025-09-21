import { Request, Response } from 'express';

export const testFileValidation = async (req: Request, res: Response) => {
  try {
    // Only allow this in development mode
    if (process.env.NODE_ENV === 'production') {
      return res.status(403).json({ error: 'Test endpoint not available in production' });
    }

    const { filename } = req.body;

    if (!filename) {
      return res.status(400).json({ error: 'Filename is required' });
    }

    // Extract file extension
    const extension = filename.split('.').pop()?.toLowerCase();
    
    // Define supported extensions (matching client config)
    const supportedExtensions = [
      'pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', // Documents
      'txt', 'csv', 'json', 'xml', // Text & Data
      'dwg', 'dxf' // CAD
    ];

    const isSupported = supportedExtensions.includes(extension || '');

    if (isSupported) {
      res.json({
        success: true,
        message: 'File type is supported',
        filename,
        extension: extension?.toUpperCase(),
        category: getCategoryForExtension(extension || ''),
        status: 'allowed'
      });
    } else {
      res.json({
        success: false,
        message: 'Unsupported file type. Please upload only the allowed formats (PDF, DOC, DOCX, XLS, XLSX, PPT, PPTX, TXT, CSV, JSON, XML, DWG, DXF).',
        filename,
        extension: extension?.toUpperCase() || 'UNKNOWN',
        status: 'rejected',
        allowedFormats: 'PDF, DOC, DOCX, XLS, XLSX, PPT, PPTX, TXT, CSV, JSON, XML, DWG, DXF'
      });
    }

  } catch (error) {
    console.error('❌ Error testing file validation:', error);
    res.status(500).json({
      error: 'Failed to test file validation',
      details: error.message
    });
  }
};

function getCategoryForExtension(extension: string): string {
  const documentTypes = ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx'];
  const textTypes = ['txt', 'csv', 'json', 'xml'];
  const cadTypes = ['dwg', 'dxf'];

  if (documentTypes.includes(extension)) return 'Documents';
  if (textTypes.includes(extension)) return 'Text & Data';
  if (cadTypes.includes(extension)) return 'CAD';
  return 'Unknown';
}
