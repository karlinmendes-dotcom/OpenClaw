/**
 * Constants for PDF content generation
 * Shared between client and server code
 */

// PDF / document corpus budget for generation prompts (characters).
// When raw extract exceeds this, summarize-corpus map-reduces the FULL doc
// into a structured brief that fits the budget (~3× the legacy 50k cap).
export const MAX_PDF_CONTENT_CHARS = 150000;

// Maximum number of images to send as vision content parts
export const MAX_VISION_IMAGES = 20;
