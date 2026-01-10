import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
    CallToolRequestSchema,
    ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { exec } from 'child_process';
import { promisify } from 'util';
import { google } from 'googleapis';
import { readFileSync, writeFileSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

// Use __dirname equivalent for ES modules to get the directory where the script is located
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const TOKEN_PATH = join(__dirname, 'token.json');
const CREDENTIALS_PATH = join(__dirname, 'credentials.json');

async function getAuthenticatedClient() {
    if (!existsSync(CREDENTIALS_PATH)) {
        throw new Error('credentials.json not found. Please download from Google Cloud Console.');
    }

    const credentials = JSON.parse(readFileSync(CREDENTIALS_PATH, 'utf8'));
    const { client_secret, client_id, redirect_uris } = credentials.installed || credentials.web;
    const oAuth2Client = new google.auth.OAuth2(client_id, client_secret, redirect_uris[0]);

    // Check if we have previously stored a token
    if (existsSync(TOKEN_PATH)) {
        const token = JSON.parse(readFileSync(TOKEN_PATH, 'utf8'));
        oAuth2Client.setCredentials(token);
        
        // Set up automatic token refresh
        oAuth2Client.on('tokens', (tokens) => {
            if (tokens.refresh_token) {
                // Store the new token if we got a refresh token
                const currentToken = JSON.parse(readFileSync(TOKEN_PATH, 'utf8'));
                const updatedToken = { ...currentToken, ...tokens };
                writeFileSync(TOKEN_PATH, JSON.stringify(updatedToken, null, 2));
            }
        });
        
        return oAuth2Client;
    }

    // If no token, we'll need to get authorization (this would need to be handled)
    throw new Error('No token found. Please authorize the application first.');
}

async function getSheetsClient() {
    const auth = await getAuthenticatedClient();
    return google.sheets({ version: 'v4', auth });
}

async function getDriveClient() {
    const auth = await getAuthenticatedClient();
    return google.drive({ version: 'v3', auth });
}

async function getGmailClient() {
    const auth = await getAuthenticatedClient();
    return google.gmail({ version: 'v1', auth });
}

// Gmail API only allows specific predefined colors
// Map user-friendly color names to Gmail's allowed palette
function getGmailColor(colorNameOrHex: string): { backgroundColor: string; textColor: string } | null {
    const colorLower = colorNameOrHex.toLowerCase().trim();
    
    // Gmail's allowed color palette (with # prefix)
    const gmailColors: Record<string, { backgroundColor: string; textColor: string }> = {
        // Yellow options
        'yellow': { backgroundColor: '#fbe983', textColor: '#000000' },
        'fbe983': { backgroundColor: '#fbe983', textColor: '#000000' },
        '#fbe983': { backgroundColor: '#fbe983', textColor: '#000000' },
        'ffeb3b': { backgroundColor: '#ffeb3b', textColor: '#000000' },
        '#ffeb3b': { backgroundColor: '#ffeb3b', textColor: '#000000' },
        
        // Orange options
        'orange': { backgroundColor: '#ffad47', textColor: '#000000' },
        'ffad47': { backgroundColor: '#ffad47', textColor: '#000000' },
        '#ffad47': { backgroundColor: '#ffad47', textColor: '#000000' },
        'ff9800': { backgroundColor: '#ff9800', textColor: '#000000' },
        '#ff9800': { backgroundColor: '#ff9800', textColor: '#000000' },
        
        // Red
        'red': { backgroundColor: '#ea4335', textColor: '#ffffff' },
        'ea4335': { backgroundColor: '#ea4335', textColor: '#ffffff' },
        '#ea4335': { backgroundColor: '#ea4335', textColor: '#ffffff' },
        
        // Blue
        'blue': { backgroundColor: '#1a73e8', textColor: '#ffffff' },
        '1a73e8': { backgroundColor: '#1a73e8', textColor: '#ffffff' },
        '#1a73e8': { backgroundColor: '#1a73e8', textColor: '#ffffff' },
        
        // Green
        'green': { backgroundColor: '#34a853', textColor: '#ffffff' },
        '34a853': { backgroundColor: '#34a853', textColor: '#ffffff' },
        '#34a853': { backgroundColor: '#34a853', textColor: '#ffffff' },
        
        // Purple
        'purple': { backgroundColor: '#9c27b0', textColor: '#ffffff' },
        '9c27b0': { backgroundColor: '#9c27b0', textColor: '#ffffff' },
        '#9c27b0': { backgroundColor: '#9c27b0', textColor: '#ffffff' },
        
        // Pink
        'pink': { backgroundColor: '#e91e63', textColor: '#ffffff' },
        'e91e63': { backgroundColor: '#e91e63', textColor: '#ffffff' },
        '#e91e63': { backgroundColor: '#e91e63', textColor: '#ffffff' },
        
        // Teal
        'teal': { backgroundColor: '#009688', textColor: '#ffffff' },
        '009688': { backgroundColor: '#009688', textColor: '#ffffff' },
        '#009688': { backgroundColor: '#009688', textColor: '#ffffff' },
    };
    
    return gmailColors[colorLower] || null;
}

// Helper function to convert color names to hex codes for Google Sheets
function getSheetColor(colorNameOrHex: string): string {
    const colorLower = colorNameOrHex.toLowerCase().trim();
    
    // Common color name to hex mapping
    const colorMap: Record<string, string> = {
        // Basic colors
        'yellow': '#ffeb3b',
        'orange': '#ff9800',
        'red': '#f44336',
        'pink': '#e91e63',
        'purple': '#9c27b0',
        'blue': '#2196f3',
        'cyan': '#00bcd4',
        'teal': '#009688',
        'green': '#4caf50',
        'lightgreen': '#8bc34a',
        'lime': '#cddc39',
        'amber': '#ffc107',
        'brown': '#795548',
        'grey': '#9e9e9e',
        'gray': '#9e9e9e',
        'bluegrey': '#607d8b',
        'bluegray': '#607d8b',
        'indigo': '#3f51b5',
        'deeporange': '#ff5722',
        'lightblue': '#03a9f4',
        'darkblue': '#1976d2',
        'darkgreen': '#388e3c',
        'darkred': '#c62828',
        'white': '#ffffff',
        'black': '#000000',
    };
    
    // If it's a named color, return the hex
    if (colorMap[colorLower]) {
        return colorMap[colorLower];
    }
    
    // If it's already a hex code (with or without #), return it normalized
    if (colorLower.startsWith('#')) {
        return colorLower;
    }
    
    // If it's a hex code without #, add it
    if (/^[0-9a-f]{6}$/i.test(colorLower)) {
        return `#${colorLower}`;
    }
    
    // If we can't parse it, throw an error
    throw new Error(`Unknown color: "${colorNameOrHex}". Use a color name (yellow, orange, red, etc.) or a hex code (e.g., #ffeb3b)`);
}

// Helper function to convert column letter(s) to zero-based index (A=0, B=1, AA=26, etc.)
function columnLetterToIndex(column: string): number {
    let result = 0;
    for (let i = 0; i < column.length; i++) {
        result = result * 26 + (column.charCodeAt(i) - 64); // A=1, B=2, etc.
    }
    return result - 1; // Convert to zero-based
}

// Helper function to convert zero-based index to column letter(s) (0=A, 1=B, 26=AA, etc.)
function indexToColumnLetter(index: number): string {
    let result = '';
    index++; // Convert to 1-based
    while (index > 0) {
        index--;
        result = String.fromCharCode(65 + (index % 26)) + result;
        index = Math.floor(index / 26);
    }
    return result;
}

// Helper function to parse A1 notation (e.g., "A1", "B5:C10")
function parseA1Notation(a1Range: string): { startRow: number; endRow: number; startCol: number; endCol: number } | null {
    // Match patterns like "A1", "A1:C10", "A", "1:5", etc.
    const rangeMatch = a1Range.match(/^([A-Z]+)(\d+)?(?::([A-Z]+)(\d+)?)?$/i);
    if (!rangeMatch || !rangeMatch[1]) return null;
    
    const startCol = columnLetterToIndex(rangeMatch[1]);
    const startRow = rangeMatch[2] ? parseInt(rangeMatch[2]) - 1 : 0; // Convert to zero-based
    const endCol = rangeMatch[3] ? columnLetterToIndex(rangeMatch[3]) : startCol;
    const endRow = rangeMatch[4] ? parseInt(rangeMatch[4]) - 1 : startRow; // Convert to zero-based
    
    return { startRow, endRow: endRow + 1, startCol, endCol: endCol + 1 }; // endRow/endCol are exclusive
}

// Helper function to get sheet dimensions (last row and column with data)
async function getSheetDimensions(sheets: any, spreadsheetId: string, sheetName: string = 'Sheet1'): Promise<{ lastRow: number; lastCol: number }> {
    try {
        // Try to read a large range to find the last row/column
        const response = await sheets.spreadsheets.values.get({
            spreadsheetId,
            range: `${sheetName}!A1:ZZ10000`, // Large range
        });
        
        const rows = response.data.values || [];
        let lastRow = rows.length;
        let lastCol = 0;
        
        // Find the last column with data
        for (const row of rows) {
            if (row && row.length > lastCol) {
                lastCol = row.length;
            }
        }
        
        // If no data, return defaults
        if (lastRow === 0) {
            return { lastRow: 1, lastCol: 1 };
        }
        
        return { lastRow, lastCol };
    } catch (error) {
        // If we can't read, return safe defaults
        return { lastRow: 1000, lastCol: 26 };
    }
}

// Helper function to parse user-friendly range specifications
async function parseRangeSpec(
    sheets: any,
    spreadsheetId: string,
    rangeSpec: string
): Promise<{ sheetId: number; startRow: number; endRow: number; startCol: number; endCol: number }> {
    // Parse sheet name if provided (e.g., "Sheet1!A1" or "Sheet1!row 5")
    let sheetName = 'Sheet1';
    let range = rangeSpec;
    
    if (rangeSpec.includes('!')) {
        const parts = rangeSpec.split('!');
        if (parts[0] && parts[1]) {
            sheetName = parts[0];
            range = parts[1];
        }
    }
    
    // Get sheet ID by name
    const spreadsheet = await sheets.spreadsheets.get({ spreadsheetId });
    const sheet = spreadsheet.data.sheets?.find((s: any) => s.properties?.title === sheetName);
    if (!sheet) {
        throw new Error(`Sheet "${sheetName}" not found`);
    }
    const sheetId = sheet.properties.sheetId;
    
    // Get sheet dimensions for "last row/column" references
    const dimensions = await getSheetDimensions(sheets, spreadsheetId, sheetName);
    
    // Parse different range formats
    const rangeLower = range.toLowerCase().trim();
    
    // Pattern: "row 5" or "row5" -> entire row 5
    const rowMatch = rangeLower.match(/^row\s*(\d+)$/);
    if (rowMatch && rowMatch[1]) {
        const rowNum = parseInt(rowMatch[1]) - 1; // Convert to zero-based
        return {
            sheetId,
            startRow: rowNum,
            endRow: rowNum + 1,
            startCol: 0,
            endCol: dimensions.lastCol,
        };
    }
    
    // Pattern: "row 5 to last row" or "row 5-last row" -> rows 5 to end
    const rowToLastMatch = rangeLower.match(/^row\s*(\d+)\s*(?:to|[-])\s*last\s*row$/);
    if (rowToLastMatch && rowToLastMatch[1]) {
        const startRowNum = parseInt(rowToLastMatch[1]) - 1; // Convert to zero-based
        return {
            sheetId,
            startRow: startRowNum,
            endRow: dimensions.lastRow,
            startCol: 0,
            endCol: dimensions.lastCol,
        };
    }
    
    // Pattern: "row 5 to 10" -> rows 5 to 10
    const rowToRowMatch = rangeLower.match(/^row\s*(\d+)\s*(?:to|[-])\s*(\d+)$/);
    if (rowToRowMatch && rowToRowMatch[1] && rowToRowMatch[2]) {
        const startRowNum = parseInt(rowToRowMatch[1]) - 1; // Convert to zero-based
        const endRowNum = parseInt(rowToRowMatch[2]); // Keep 1-based for endRow (exclusive)
        return {
            sheetId,
            startRow: startRowNum,
            endRow: endRowNum,
            startCol: 0,
            endCol: dimensions.lastCol,
        };
    }
    
    // Pattern: "column A" or "columnA" -> entire column A
    const colMatch = rangeLower.match(/^column\s*([A-Z]+)$/i);
    if (colMatch && colMatch[1]) {
        const colIndex = columnLetterToIndex(colMatch[1].toUpperCase());
        return {
            sheetId,
            startRow: 0,
            endRow: dimensions.lastRow,
            startCol: colIndex,
            endCol: colIndex + 1,
        };
    }
    
    // Pattern: "column A to last column" -> columns A to end
    const colToLastMatch = rangeLower.match(/^column\s*([A-Z]+)\s*(?:to|[-])\s*last\s*column$/i);
    if (colToLastMatch && colToLastMatch[1]) {
        const startColIndex = columnLetterToIndex(colToLastMatch[1].toUpperCase());
        return {
            sheetId,
            startRow: 0,
            endRow: dimensions.lastRow,
            startCol: startColIndex,
            endCol: dimensions.lastCol,
        };
    }
    
    // Pattern: "column A to C" -> columns A to C
    const colToColMatch = rangeLower.match(/^column\s*([A-Z]+)\s*(?:to|[-])\s*([A-Z]+)$/i);
    if (colToColMatch && colToColMatch[1] && colToColMatch[2]) {
        const startColIndex = columnLetterToIndex(colToColMatch[1].toUpperCase());
        const endColIndex = columnLetterToIndex(colToColMatch[2].toUpperCase()) + 1; // +1 for exclusive
        return {
            sheetId,
            startRow: 0,
            endRow: dimensions.lastRow,
            startCol: startColIndex,
            endCol: endColIndex,
        };
    }
    
    // Try parsing as A1 notation (e.g., "A1:C10")
    const a1Parsed = parseA1Notation(range);
    if (a1Parsed) {
        return {
            sheetId,
            ...a1Parsed,
        };
    }
    
    // Default: if we can't parse, throw an error
    throw new Error(`Could not parse range: "${rangeSpec}". Use formats like "row 5", "row 5 to last row", "column A", "column A to last column", or "A1:C10"`);
}

// ============================================================================
// REUSABLE TOOL FUNCTIONS
// These functions contain the core logic and can be called directly
// ============================================================================

type EmailData = {
    id: string;
    date: string;
    from: string;
    subject: string;
    body: string;
    snippet: string;
    link: string;
    threadId: string;
};

// Extract email body from Gmail message payload
function extractEmailBody(part: any, preferText: boolean = true): string {
    const mimeType = part.mimeType || '';
    
    if (part.body?.data && (mimeType === 'text/plain' || mimeType === 'text/html')) {
        const decoded = Buffer.from(part.body.data, 'base64').toString('utf-8');
        if (mimeType === 'text/plain' || (!preferText && mimeType === 'text/html')) {
            return decoded;
        }
    }
    
    if (part.parts) {
        let textBody = '';
        let htmlBody = '';
        
        for (const p of part.parts) {
            const extracted = extractEmailBody(p, preferText);
            if (p.mimeType === 'text/plain') {
                textBody = extracted;
            } else if (p.mimeType === 'text/html') {
                htmlBody = extracted;
            }
        }
        
        return textBody || htmlBody || part.parts.map((p: any) => extractEmailBody(p, preferText)).join('\n');
    }
    
    return '';
}

// Read emails from Gmail (returns raw email data)
async function readEmailsInternal(hours?: number, days?: number, maxResults: number = 100, query?: string): Promise<EmailData[]> {
    const gmail = await getGmailClient();
    
    let dateStr: string = '';
    if (hours !== undefined) {
        const hoursAgo = new Date();
        hoursAgo.setHours(hoursAgo.getHours() - hours);
        const timestamp = Math.floor(hoursAgo.getTime() / 1000);
        // For hours, use timestamp format
        dateStr = `after:${timestamp}`;
    } else if (days !== undefined) {
        const date = new Date();
        date.setDate(date.getDate() - days);
        dateStr = `${date.getFullYear()}/${String(date.getMonth() + 1).padStart(2, '0')}/${String(date.getDate()).padStart(2, '0')}`;
        dateStr = `after:${dateStr}`;
    } else {
        const date = new Date();
        date.setDate(date.getDate() - 5);
        dateStr = `${date.getFullYear()}/${String(date.getMonth() + 1).padStart(2, '0')}/${String(date.getDate()).padStart(2, '0')}`;
        dateStr = `after:${dateStr}`;
    }
    
    // Combine time filter with custom query if provided
    const gmailQuery = query ? `${dateStr} ${query}` : dateStr;
    
    const listResponse = await gmail.users.messages.list({
        userId: 'me',
        q: gmailQuery,
        maxResults: maxResults,
    });
    
    const messages = listResponse.data.messages || [];
    
    const emailPromises = messages.map(async (msg) => {
        if (!msg.id) return null;
        
        const messageResponse = await gmail.users.messages.get({
            userId: 'me',
            id: msg.id,
            format: 'full',
        });
        
        const message = messageResponse.data;
        const headers = message.payload?.headers || [];
        
        const getHeader = (name: string) => {
            const header = headers.find(h => h.name?.toLowerCase() === name.toLowerCase());
            return header?.value || '';
        };
        
        let body = '';
        const snippet = message.snippet || '';
        
        if (message.payload) {
            body = extractEmailBody(message.payload);
        }
        
        return {
            id: message.id || '',
            date: getHeader('Date'),
            from: getHeader('From'),
            subject: getHeader('Subject'),
            body: body || snippet,
            snippet: snippet,
            link: `https://mail.google.com/mail/u/0/#inbox/${message.id}`,
            threadId: message.threadId || '',
        };
    });
    
    return (await Promise.all(emailPromises)).filter(e => e !== null) as EmailData[];
}

// Find spreadsheet by name
async function findSpreadsheetByName(spreadsheetName: string): Promise<{ id: string; name: string } | null> {
    const drive = await getDriveClient();
    const searchResponse = await drive.files.list({
        q: `mimeType='application/vnd.google-apps.spreadsheet' and name contains '${spreadsheetName}' and trashed=false`,
        pageSize: 10,
        fields: 'files(id, name)',
    });
    
    const files = searchResponse.data.files || [];
    if (files.length === 0 || !files[0]) {
        return null;
    }
    
    return {
        id: files[0].id || '',
        name: files[0].name || spreadsheetName,
    };
}

// Write data to Google Sheet (returns success)
async function writeToSheetInternal(spreadsheetId: string, range: string, values: any[][]): Promise<void> {
    const sheets = await getSheetsClient();
    await sheets.spreadsheets.values.update({
        spreadsheetId,
        range,
        valueInputOption: 'RAW',
        requestBody: { values },
    });
}

// Get next available row in a sheet
async function getNextRowInSheet(spreadsheetId: string, sheetName: string): Promise<number> {
    try {
        const sheets = await getSheetsClient();
        const currentData = await sheets.spreadsheets.values.get({
            spreadsheetId,
            range: `${sheetName}!A:A`,
        });
        return (currentData.data.values?.length || 1) + 1;
    } catch (e) {
        // Tab might not exist, start at row 2 (after header)
        return 2;
    }
}

// Add label to email (creates label if needed)
async function addLabelToEmailInternal(messageId: string, labelName: string): Promise<void> {
    const gmail = await getGmailClient();
    
    // Get or create the label
    let labelId: string;
    const labelsResponse = await gmail.users.labels.list({ userId: 'me' });
    const existingLabel = labelsResponse.data.labels?.find(l => l.name === labelName);
    
    if (existingLabel && existingLabel.id) {
        labelId = existingLabel.id;
    } else {
        const createResponse = await gmail.users.labels.create({
            userId: 'me',
            requestBody: {
                name: labelName,
                labelListVisibility: 'labelShow',
                messageListVisibility: 'show',
            },
        });
        labelId = createResponse.data.id || '';
    }
    
    // Add the label to the message
    await gmail.users.messages.modify({
        userId: 'me',
        id: messageId,
        requestBody: {
            addLabelIds: [labelId],
        },
    });
}

// Open spreadsheet in browser
async function openSpreadsheetInternal(spreadsheetId: string): Promise<void> {
    const execAsync = promisify(exec);
    const spreadsheetUrl = `https://docs.google.com/spreadsheets/d/${spreadsheetId}#gid=0`;
    await execAsync(`open "${spreadsheetUrl}"`);
}

// Email classification helper functions
function classifyEmail(subject: string, body: string, from: string): 'application' | 'interview' | 'rejection' | 'unknown' {
    const subjectLower = subject.toLowerCase();
    const bodyLower = body.toLowerCase();
    const combined = `${subjectLower} ${bodyLower}`;
    
    const rejectionKeywords = [
        'unfortunately', 'not moving forward', 'not selected', 'we regret',
        'decided to move forward with other candidates', 'other qualified candidates',
        'not a fit', 'not proceed', 'decline', 'regret to inform', 'not chosen',
        'we have chosen another candidate', 'position has been filled',
        'thank you for your interest', 'not selected for this role',
        'difficult decision', 'many qualified applicants'
    ];
    
    const interviewKeywords = [
        'interview', 'schedule a call', 'next steps', 'would like to chat',
        'phone screen', 'video call', 'zoom', 'meet', 'discuss your application',
        'next round', 'interview process', 'availability for', 'time to connect'
    ];
    
    const applicationKeywords = [
        'thank you for your application', 'application received', 'you applied',
        'application confirmation', 'we received your application',
        'thank you for applying', 'application submitted', 'received your resume'
    ];
    
    if (rejectionKeywords.some(keyword => combined.includes(keyword))) {
        return 'rejection';
    }
    
    if (interviewKeywords.some(keyword => combined.includes(keyword))) {
        return 'interview';
    }
    
    if (applicationKeywords.some(keyword => combined.includes(keyword))) {
        return 'application';
    }
    
    return 'unknown';
}

function extractCompanyName(from: string, subject: string): string {
    const emailMatch = from.match(/@([^.]+)\./);
    if (emailMatch && emailMatch[1]) {
        const domain = emailMatch[1];
        return domain.charAt(0).toUpperCase() + domain.slice(1).replace(/[-_]/g, ' ');
    }
    
    const nameMatch = from.match(/^([^<]+)</);
    if (nameMatch && nameMatch[1]) {
        return nameMatch[1].trim();
    }
    
    return from.split('@')[0] || 'Unknown Company';
}

function extractPosition(subject: string, body: string): string {
    const combined = `${subject} ${body}`;
    
    const positionPatterns = [
        /position[:\s]+([^.\n,]+)/i,
        /role[:\s]+([^.\n,]+)/i,
        /([A-Z][a-z]+ (Engineer|Developer|Manager|Analyst|Designer|Architect))/,
        /(Software|Senior|Junior|Lead)\s+([A-Z][a-z]+)/i
    ];
    
    for (const pattern of positionPatterns) {
        const match = combined.match(pattern);
        if (match && match[1]) {
            return match[1].trim();
        }
    }
    
    return 'Unknown Position';
}

function formatDateForSheet(dateString: string): string {
    try {
        const date = new Date(dateString);
        if (!isNaN(date.getTime())) {
            return date.toLocaleDateString('en-US', { 
                year: 'numeric', 
                month: 'short', 
                day: 'numeric' 
            });
        }
    } catch (e) {
        // Ignore parsing errors
    }
    return dateString || new Date().toLocaleDateString();
}

// 1. Create the server instance
const server = new Server(
    { name: "my-first-server", version: "1.0.0" },
    { capabilities: { tools: {} } }
);

// 2. Tell the AI what tools are available
server.setRequestHandler(ListToolsRequestSchema, async () => {
    return {
        tools: [
            {
                name: "greet_user",
                description: "A tool that greets a user by name",
                inputSchema: {
                    type: "object",
                    properties: {
                        name: { type: "string", description: "The name of the person" },
                    },
                    required: ["name"],
                },
            },
            {
                name: "open_google_sheets",
                description: "Opens Google Sheets in the default web browser",
                inputSchema: {
                    type: "object",
                    properties: {
                        url: {
                            type: "string",
                            description: "Optional: Specific Google Sheets URL to open. If not provided, opens Google Sheets homepage."
                        },
                    },
                    required: [],
                },
            },
            {
                name: "write_google_sheet",
                description: "Writes data to a Google Sheets spreadsheet",
                inputSchema: {
                    type: "object",
                    properties: {
                        spreadsheetId: {
                            type: "string",
                            description: "The ID of the Google Sheets spreadsheet"
                        },
                        range: {
                            type: "string",
                            description: "The range to write to (e.g., 'Sheet1!A1')"
                        },
                        values: {
                            type: "array",
                            description: "Array of rows, each row is an array of values"
                        },
                    },
                    required: ["spreadsheetId", "range", "values"],
                },
            },
            {
                name: "read_google_sheet",
                description: "Reads data from a Google Sheets spreadsheet",
                inputSchema: {
                    type: "object",
                    properties: {
                        spreadsheetId: {
                            type: "string",
                            description: "The ID of the Google Sheets spreadsheet (from the URL)"
                        },
                        range: {
                            type: "string",
                            description: "The range to read (e.g., 'Sheet1!A1:D10' or 'Sheet1'). If not provided, reads the entire sheet."
                        },
                    },
                    required: ["spreadsheetId"],
                },
            },
            {
                name: "list_google_sheets",
                description: "Lists all sheets (tabs) in a Google Sheets spreadsheet",
                inputSchema: {
                    type: "object",
                    properties: {
                        spreadsheetId: {
                            type: "string",
                            description: "The ID of the Google Sheets spreadsheet (from the URL)"
                        },
                    },
                    required: ["spreadsheetId"],
                },
            },
            {
                name: "list_all_google_sheets",
                description: "Lists all Google Sheets spreadsheets in your Google Drive",
                inputSchema: {
                    type: "object",
                    properties: {
                        maxResults: {
                            type: "number",
                            description: "Maximum number of spreadsheets to return (default: 100)"
                        },
                    },
                    required: [],
                },
            },
            {
                name: "read_emails",
                description: "Reads emails from Gmail inbox for the last N days",
                inputSchema: {
                    type: "object",
                    properties: {
                        days: {
                            type: "number",
                            description: "Number of days to look back (default: 5)"
                        },
                        maxResults: {
                            type: "number",
                            description: "Maximum number of emails to return (default: 50)"
                        },
                    },
                    required: [],
                },
            },
            {
                name: "read_job_application_emails",
                description: "Reads job application confirmation emails from Gmail (filters for 'thank you for your application', 'you applied', 'application received', etc.)",
                inputSchema: {
                    type: "object",
                    properties: {
                        days: {
                            type: "number",
                            description: "Number of days to look back (default: 5)"
                        },
                        maxResults: {
                            type: "number",
                            description: "Maximum number of emails to return (default: 100)"
                        },
                    },
                    required: [],
                },
            },
            {
                name: "open_email",
                description: "Opens a Gmail email in the default web browser",
                inputSchema: {
                    type: "object",
                    properties: {
                        messageId: {
                            type: "string",
                            description: "Gmail message ID"
                        },
                    },
                    required: ["messageId"],
                },
            },
            {
                name: "add_email_label",
                description: "Adds a label to a Gmail email",
                inputSchema: {
                    type: "object",
                    properties: {
                        messageId: {
                            type: "string",
                            description: "Gmail message ID"
                        },
                        labelName: {
                            type: "string",
                            description: "Name of the label to add"
                        },
                    },
                    required: ["messageId", "labelName"],
                },
            },
            {
                name: "remove_email_label",
                description: "Removes a label from a Gmail email",
                inputSchema: {
                    type: "object",
                    properties: {
                        messageId: {
                            type: "string",
                            description: "Gmail message ID"
                        },
                        labelName: {
                            type: "string",
                            description: "Name of the label to remove"
                        },
                    },
                    required: ["messageId", "labelName"],
                },
            },
            {
                name: "create_label",
                description: "Creates a new Gmail label with optional color",
                inputSchema: {
                    type: "object",
                    properties: {
                        labelName: {
                            type: "string",
                            description: "Name of the label to create"
                        },
                        backgroundColor: {
                            type: "string",
                            description: "Background color in hex format (e.g., '#1a73e8' for blue, '#ea4335' for red). Optional."
                        },
                        textColor: {
                            type: "string",
                            description: "Text color in hex format (e.g., '#ffffff' for white). Optional."
                        },
                    },
                    required: ["labelName"],
                },
            },
            {
                name: "list_labels",
                description: "Lists all Gmail labels",
                inputSchema: {
                    type: "object",
                    properties: {},
                    required: [],
                },
            },
            {
                name: "update_label",
                description: "Updates a Gmail label's properties including color",
                inputSchema: {
                    type: "object",
                    properties: {
                        labelId: {
                            type: "string",
                            description: "Label ID (use list_labels to find it)"
                        },
                        labelName: {
                            type: "string",
                            description: "New name for the label (optional)"
                        },
                        backgroundColor: {
                            type: "string",
                            description: "Background color in hex format (e.g., '#1a73e8')"
                        },
                        textColor: {
                            type: "string",
                            description: "Text color in hex format (e.g., '#ffffff')"
                        },
                    },
                    required: ["labelId"],
                },
            },
            {
                name: "format_google_sheet",
                description: "Applies formatting to cells in a Google Sheets spreadsheet. Range can be specified as: 'row 5' (entire row), 'row 5 to last row' (rows 5 to end), 'column A' (entire column), 'column A to last column' (columns A to end), or 'A1:C10' (specific range).",
                inputSchema: {
                    type: "object",
                    properties: {
                        spreadsheetId: {
                            type: "string",
                            description: "The ID of the Google Sheets spreadsheet"
                        },
                        range: {
                            type: "string",
                            description: "The range to format. Examples: 'row 5', 'row 5 to last row', 'column A', 'column A to last column', 'A1:C10', 'Sheet1!A1:C10'"
                        },
                        backgroundColor: {
                            type: "string",
                            description: "Background color (e.g., 'yellow', 'orange', '#ffeb3b')"
                        },
                        textColor: {
                            type: "string",
                            description: "Text color (e.g., 'black', 'white', '#000000')"
                        },
                        bold: {
                            type: "boolean",
                            description: "Make text bold"
                        },
                        italic: {
                            type: "boolean",
                            description: "Make text italic"
                        },
                        fontSize: {
                            type: "number",
                            description: "Font size (e.g., 12, 14, 16)"
                        },
                        horizontalAlignment: {
                            type: "string",
                            description: "Horizontal alignment: 'LEFT', 'CENTER', 'RIGHT'"
                        },
                        verticalAlignment: {
                            type: "string",
                            description: "Vertical alignment: 'TOP', 'MIDDLE', 'BOTTOM'"
                        },
                    },
                    required: ["spreadsheetId", "range"],
                },
            },
            {
                name: "process_job_emails_to_tracker",
                description: "Automatically processes job-related emails from a specified time frame and updates the job tracker spreadsheet. Opens the tracker, finds job-related emails (applications, interviews, rejections), and adds them to the appropriate tabs. For rejections, also adds a label to the email.",
                inputSchema: {
                    type: "object",
                    properties: {
                        timeFrameHours: {
                            type: "number",
                            description: "Number of hours to look back for emails (e.g., 10, 36, 48)"
                        },
                        spreadsheetId: {
                            type: "string",
                            description: "Optional: The Google Sheets spreadsheet ID. If not provided, will search for 'dima job tracker' spreadsheet."
                        },
                        spreadsheetName: {
                            type: "string",
                            description: "Optional: Name of the spreadsheet to find (default: 'dima job tracker'). Only used if spreadsheetId is not provided."
                        },
                        jobsTabName: {
                            type: "string",
                            description: "Name of the jobs tab to open/view (default: 'jobs')"
                        },
                        applicationsTabName: {
                            type: "string",
                            description: "Name of the tab for job applications (default: 'Job Applications')"
                        },
                        interviewsTabName: {
                            type: "string",
                            description: "Name of the tab for interviews (default: 'Job Interviews')"
                        },
                        rejectionsTabName: {
                            type: "string",
                            description: "Name of the tab for rejections (default: 'Job Rejections')"
                        },
                        rejectionLabelName: {
                            type: "string",
                            description: "Label name to add to rejection emails (default: 'Job Rejections')"
                        }
                    },
                    required: ["timeFrameHours"]
                }
            },
        ],
    };
});

// 3. Define what happens when the AI actually calls the tool
server.setRequestHandler(CallToolRequestSchema, async (request) => {
    if (request.params.name === "greet_user") {
        const name = request.params.arguments?.name;
        if (typeof name !== 'string') {
            throw new Error("Missing or invalid 'name' argument");
        }
        return {
            content: [{ type: "text", text: `Hello, ${name}! Your MCP server is working!` }],
        };
    }

    if (request.params.name === "open_google_sheets") {
        const execAsync = promisify(exec);

        const url = request.params.arguments?.url as string | undefined;
        const targetUrl = url || 'https://sheets.google.com';

        try {
            // Use macOS 'open' command to open URL in default browser
            await execAsync(`open "${targetUrl}"`);
            return {
                content: [{
                    type: "text",
                    text: `Opened Google Sheets${url ? ' at the specified URL' : ''} in your default browser.`
                }],
            };
        } catch (error) {
            throw new Error(`Failed to open Google Sheets: ${error instanceof Error ? error.message : 'Unknown error'}`);
        }
    }
    if (request.params.name === "write_google_sheet") {
        const spreadsheetId = request.params.arguments?.spreadsheetId as string;
        const range = request.params.arguments?.range as string;
        const values = request.params.arguments?.values as any[][];

        try {
            await writeToSheetInternal(spreadsheetId, range, values);
            return {
                content: [{
                    type: "text",
                    text: `Successfully wrote data to ${range}`
                }],
            };
        } catch (error) {
            throw new Error(`Failed to write to sheet: ${error instanceof Error ? error.message : 'Unknown error'}`);
        }
    }

    if (request.params.name === "format_google_sheet") {
        const spreadsheetId = request.params.arguments?.spreadsheetId as string;
        const range = request.params.arguments?.range as string;
        const backgroundColor = request.params.arguments?.backgroundColor as string | undefined;
        const textColor = request.params.arguments?.textColor as string | undefined;
        const bold = request.params.arguments?.bold as boolean | undefined;
        const italic = request.params.arguments?.italic as boolean | undefined;
        const fontSize = request.params.arguments?.fontSize as number | undefined;
        const horizontalAlignment = request.params.arguments?.horizontalAlignment as string | undefined;
        const verticalAlignment = request.params.arguments?.verticalAlignment as string | undefined;
        
        if (!spreadsheetId || !range) {
            throw new Error("Missing required parameters: spreadsheetId and range");
        }
        
        try {
            const sheets = await getSheetsClient();
            
            // Parse the range using our helper function
            const rangeInfo = await parseRangeSpec(sheets, spreadsheetId, range);
            
            // Build the formatting request
            const userEnteredFormat: any = {};
            
            // Background color - convert color name to hex if needed
            if (backgroundColor) {
                const bgColorHex = getSheetColor(backgroundColor);
                userEnteredFormat.backgroundColor = {
                    red: parseInt(bgColorHex.slice(1, 3), 16) / 255,
                    green: parseInt(bgColorHex.slice(3, 5), 16) / 255,
                    blue: parseInt(bgColorHex.slice(5, 7), 16) / 255,
                };
            }
            
            // Text color - convert color name to hex if needed
            if (textColor) {
                const txtColorHex = getSheetColor(textColor);
                userEnteredFormat.textFormat = userEnteredFormat.textFormat || {};
                userEnteredFormat.textFormat.foregroundColor = {
                    red: parseInt(txtColorHex.slice(1, 3), 16) / 255,
                    green: parseInt(txtColorHex.slice(3, 5), 16) / 255,
                    blue: parseInt(txtColorHex.slice(5, 7), 16) / 255,
                };
            }
            
            // Bold
            if (bold !== undefined) {
                userEnteredFormat.textFormat = userEnteredFormat.textFormat || {};
                userEnteredFormat.textFormat.bold = bold;
            }
            
            // Italic
            if (italic !== undefined) {
                userEnteredFormat.textFormat = userEnteredFormat.textFormat || {};
                userEnteredFormat.textFormat.italic = italic;
            }
            
            // Font size
            if (fontSize !== undefined) {
                userEnteredFormat.textFormat = userEnteredFormat.textFormat || {};
                userEnteredFormat.textFormat.fontSize = fontSize;
            }
            
            // Horizontal alignment
            if (horizontalAlignment) {
                userEnteredFormat.horizontalAlignment = horizontalAlignment.toUpperCase();
            }
            
            // Vertical alignment
            if (verticalAlignment) {
                userEnteredFormat.verticalAlignment = verticalAlignment.toUpperCase();
            }
            
            // Only create request if there's formatting to apply
            if (Object.keys(userEnteredFormat).length === 0) {
                throw new Error("No formatting options provided");
            }
            
            // Apply formatting using the parsed range
            await sheets.spreadsheets.batchUpdate({
                spreadsheetId,
                requestBody: {
                    requests: [{
                        repeatCell: {
                            range: {
                                sheetId: rangeInfo.sheetId,
                                startRowIndex: rangeInfo.startRow,
                                endRowIndex: rangeInfo.endRow,
                                startColumnIndex: rangeInfo.startCol,
                                endColumnIndex: rangeInfo.endCol,
                            },
                            cell: {
                                userEnteredFormat: userEnteredFormat,
                            },
                            fields: 'userEnteredFormat(backgroundColor,textFormat,horizontalAlignment,verticalAlignment)',
                        },
                    }],
                },
            });
            
            const formatSummary = [];
            if (backgroundColor) formatSummary.push(`background: ${backgroundColor}`);
            if (textColor) formatSummary.push(`text color: ${textColor}`);
            if (bold) formatSummary.push('bold');
            if (italic) formatSummary.push('italic');
            if (fontSize) formatSummary.push(`font size: ${fontSize}`);
            if (horizontalAlignment) formatSummary.push(`align: ${horizontalAlignment}`);
            if (verticalAlignment) formatSummary.push(`vertical: ${verticalAlignment}`);
            
            return {
                content: [{
                    type: "text",
                    text: `Successfully applied formatting to ${range}: ${formatSummary.join(', ')}`
                }],
            };
        } catch (error) {
            throw new Error(`Failed to format sheet: ${error instanceof Error ? error.message : 'Unknown error'}`);
        }
    }

    if (request.params.name === "read_google_sheet") {
        const spreadsheetId = request.params.arguments?.spreadsheetId as string;
        const range = (request.params.arguments?.range as string) || 'Sheet1';
        
        try {
            const sheets = await getSheetsClient();
            const response = await sheets.spreadsheets.values.get({
                spreadsheetId,
                range,
            });
            
            const rows = response.data.values || [];
            
            if (rows.length === 0) {
                return {
                    content: [{ 
                        type: "text", 
                        text: `No data found in range ${range}` 
                    }],
                };
            }
            
            // Format the data nicely
            const formattedData = rows.map((row, index) => 
                `Row ${index + 1}: ${row.join(' | ')}`
            ).join('\n');
            
            return {
                content: [{ 
                    type: "text", 
                    text: `Sheet data from ${range}:\n\n${formattedData}\n\nTotal rows: ${rows.length}` 
                }],
            };
        } catch (error) {
            throw new Error(`Failed to read sheet: ${error instanceof Error ? error.message : 'Unknown error'}`);
        }
    }

    if (request.params.name === "list_google_sheets") {
        const spreadsheetId = request.params.arguments?.spreadsheetId as string;
        
        try {
            const sheets = await getSheetsClient();
            const response = await sheets.spreadsheets.get({
                spreadsheetId,
            });
            
            const sheetList = response.data.sheets || [];
            
            if (sheetList.length === 0) {
                return {
                    content: [{ 
                        type: "text", 
                        text: `No sheets found in this spreadsheet.` 
                    }],
                };
            }
            
            // Format the list of sheets
            const sheetNames = sheetList.map((sheet, index) => {
                const sheetTitle = sheet.properties?.title || 'Untitled';
                const sheetId = sheet.properties?.sheetId;
                const rowCount = sheet.properties?.gridProperties?.rowCount || 0;
                const columnCount = sheet.properties?.gridProperties?.columnCount || 0;
                return `${index + 1}. "${sheetTitle}" (ID: ${sheetId}, Size: ${rowCount} rows × ${columnCount} cols)`;
            }).join('\n');
            
            return {
                content: [{ 
                    type: "text", 
                    text: `Sheets in this spreadsheet:\n\n${sheetNames}\n\nTotal sheets: ${sheetList.length}` 
                }],
            };
        } catch (error) {
            throw new Error(`Failed to list sheets: ${error instanceof Error ? error.message : 'Unknown error'}`);
        }
    }

    if (request.params.name === "list_all_google_sheets") {
        const maxResults = (request.params.arguments?.maxResults as number) || 100;
        
        try {
            const drive = await getDriveClient();
            const response = await drive.files.list({
                q: "mimeType='application/vnd.google-apps.spreadsheet' and trashed=false",
                pageSize: maxResults,
                fields: 'files(id, name, createdTime, modifiedTime, webViewLink)',
                orderBy: 'modifiedTime desc',
            });
            
            const files = response.data.files || [];
            
            if (files.length === 0) {
                return {
                    content: [{ 
                        type: "text", 
                        text: `No Google Sheets found in your Google Drive.` 
                    }],
                };
            }
            
            // Format the list of spreadsheets
            const spreadsheetList = files.map((file, index) => {
                const name = file.name || 'Untitled';
                const id = file.id || 'Unknown';
                const created = file.createdTime ? new Date(file.createdTime).toLocaleDateString() : 'Unknown';
                const modified = file.modifiedTime ? new Date(file.modifiedTime).toLocaleDateString() : 'Unknown';
                const link = file.webViewLink || `https://docs.google.com/spreadsheets/d/${id}`;
                return `${index + 1}. "${name}"\n   ID: ${id}\n   Created: ${created} | Modified: ${modified}\n   Link: ${link}`;
            }).join('\n\n');
            
            return {
                content: [{ 
                    type: "text", 
                    text: `Your Google Sheets spreadsheets:\n\n${spreadsheetList}\n\nTotal spreadsheets: ${files.length}` 
                }],
            };
        } catch (error) {
            // Log full error details for debugging
            const fullError = error instanceof Error ? {
                message: error.message,
                stack: error.stack,
                name: error.name
            } : error;
            
            console.error('Error listing spreadsheets:', JSON.stringify(fullError, null, 2));
            
            const errorMessage = error instanceof Error ? error.message : String(error);
            // Provide more detailed error information
            if (errorMessage.includes('invalid_grant') || errorMessage.includes('unauthorized') || errorMessage.includes('401')) {
                throw new Error(`Authentication error: ${errorMessage}. You may need to re-authorize by deleting token.json and running node authorize.js again.`);
            }
            if (errorMessage.includes('403') || errorMessage.includes('permission')) {
                throw new Error(`Permission error: ${errorMessage}. Make sure the Drive API scope is included in your token.`);
            }
            throw new Error(`Failed to list spreadsheets: ${errorMessage}. Full error: ${JSON.stringify(fullError)}`);
        }
    }

    if (request.params.name === "read_emails") {
        const days = (request.params.arguments?.days as number) || 5;
        const maxResults = (request.params.arguments?.maxResults as number) || 50;
        
        try {
            const emails = await readEmailsInternal(undefined, days, maxResults);
            
            if (emails.length === 0) {
                return {
                    content: [{ 
                        type: "text", 
                        text: `No emails found in the last ${days} days.` 
                    }],
                };
            }
            
            // Format emails for display
            const emailList = emails.map((email, index) => {
                const bodyPreview = email.body.length > 500 
                    ? email.body.substring(0, 500) + '...' 
                    : email.body;
                return `Email ${index + 1}:
ID: ${email.id}
Subject: ${email.subject}
From: ${email.from}
Date: ${email.date}
Link: ${email.link}
Thread ID: ${email.threadId}

Body:
${bodyPreview}

---`;
            }).join('\n\n');
            
            const summary = emails.map((email, index) => {
                return `${index + 1}. ${email.subject} - From: ${email.from} - Date: ${email.date}`;
            }).join('\n');
            
            return {
                content: [{ 
                    type: "text", 
                    text: `Emails from the last ${days} days (${emails.length} total):\n\n${emailList}\n\n=== SUMMARY ===\n${summary}\n\nAll email bodies are included above for AI analysis to detect job-related emails.` 
                }],
            };
        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : String(error);
            if (errorMessage.includes('403') || errorMessage.includes('Gmail API')) {
                throw new Error(`Gmail API error: ${errorMessage}. Make sure Gmail API is enabled in Google Cloud Console.`);
            }
            throw new Error(`Failed to read emails: ${errorMessage}`);
        }
    }

    if (request.params.name === "read_job_application_emails") {
        const days = (request.params.arguments?.days as number) || 5;
        const maxResults = (request.params.arguments?.maxResults as number) || 100;
        
        try {
            const date = new Date();
            date.setDate(date.getDate() - days);
            const dateStr = `${date.getFullYear()}/${String(date.getMonth() + 1).padStart(2, '0')}/${String(date.getDate()).padStart(2, '0')}`;
            
            const gmail = await getGmailClient();
            const jobSearchQuery = `after:${dateStr} (subject:"thank you for your application" OR subject:"application received" OR subject:"you applied" OR subject:"thank you for applying" OR subject:"application confirmation" OR subject:"we received your application" OR body:"thank you for your application" OR body:"application received" OR body:"you applied to")`;
            
            const listResponse = await gmail.users.messages.list({
                userId: 'me',
                q: jobSearchQuery,
                maxResults: maxResults,
            });
            
            const messages = listResponse.data.messages || [];
            
            if (messages.length === 0) {
                return {
                    content: [{ 
                        type: "text", 
                        text: `No job application emails found in the last ${days} days.` 
                    }],
                };
            }
            
            const emailPromises = messages.map(async (msg) => {
                if (!msg.id) return null;
                const messageResponse = await gmail.users.messages.get({
                    userId: 'me',
                    id: msg.id,
                    format: 'full',
                });
                const message = messageResponse.data;
                const headers = message.payload?.headers || [];
                const getHeader = (name: string) => {
                    const header = headers.find(h => h.name?.toLowerCase() === name.toLowerCase());
                    return header?.value || '';
                };
                let body = '';
                let snippet = message.snippet || '';
                const extractBody = (part: any): string => {
                    if (part.body?.data) {
                        return Buffer.from(part.body.data, 'base64').toString('utf-8');
                    }
                    if (part.parts) {
                        return part.parts.map((p: any) => extractBody(p)).join('\n');
                    }
                    return '';
                };
                if (message.payload) {
                    body = extractBody(message.payload);
                }
                return {
                    id: message.id || '',
                    date: getHeader('Date'),
                    from: getHeader('From'),
                    subject: getHeader('Subject'),
                    body: body || snippet,
                    snippet: snippet,
                    link: `https://mail.google.com/mail/u/0/#inbox/${message.id}`,
                    threadId: message.threadId || '',
                };
            });
            
            const emails = (await Promise.all(emailPromises)).filter(e => e !== null);
            const emailList = emails.map((email, index) => {
                if (!email) return '';
                return `Email ${index + 1}:\nID: ${email.id}\nSubject: ${email.subject}\nFrom: ${email.from}\nDate: ${email.date}\nLink: ${email.link}\n\nBody:\n${email.body}\n\n---`;
            }).join('\n\n');
            
            return {
                content: [{ 
                    type: "text", 
                    text: `Job application emails from the last ${days} days (${emails.length} found):\n\n${emailList}\n\nThese emails are pre-filtered for job application confirmations.` 
                }],
            };
        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : String(error);
            if (errorMessage.includes('403') || errorMessage.includes('Gmail API')) {
                throw new Error(`Gmail API error: ${errorMessage}. Make sure Gmail API is enabled.`);
            }
            throw new Error(`Failed to read job application emails: ${errorMessage}`);
        }
    }

    if (request.params.name === "open_email") {
        const messageId = request.params.arguments?.messageId as string;
        
        if (!messageId) {
            throw new Error("Missing required parameter: messageId");
        }
        
        try {
            const execAsync = promisify(exec);
            const emailUrl = `https://mail.google.com/mail/u/0/#inbox/${messageId}`;
            await execAsync(`open "${emailUrl}"`);
            
            return {
                content: [{ 
                    type: "text", 
                    text: `Opened email ${messageId} in your default browser.` 
                }],
            };
        } catch (error) {
            throw new Error(`Failed to open email: ${error instanceof Error ? error.message : 'Unknown error'}`);
        }
    }

    if (request.params.name === "add_email_label") {
        const messageId = request.params.arguments?.messageId as string;
        const labelName = request.params.arguments?.labelName as string;
        
        if (!messageId || !labelName) {
            throw new Error("Missing required parameters: messageId and labelName");
        }
        
        try {
            await addLabelToEmailInternal(messageId, labelName);
            return {
                content: [{ 
                    type: "text", 
                    text: `Successfully added label "${labelName}" to email ${messageId}` 
                }],
            };
        } catch (error) {
            throw new Error(`Failed to add label: ${error instanceof Error ? error.message : 'Unknown error'}`);
        }
    }

    if (request.params.name === "remove_email_label") {
        const messageId = request.params.arguments?.messageId as string;
        const labelName = request.params.arguments?.labelName as string;
        
        if (!messageId || !labelName) {
            throw new Error("Missing required parameters: messageId and labelName");
        }
        
        try {
            const gmail = await getGmailClient();
            
            // Find the label ID
            const labelsResponse = await gmail.users.labels.list({ userId: 'me' });
            const label = labelsResponse.data.labels?.find(l => l.name === labelName);
            
            if (!label || !label.id) {
                throw new Error(`Label "${labelName}" not found`);
            }
            
            // Remove the label from the message
            await gmail.users.messages.modify({
                userId: 'me',
                id: messageId,
                requestBody: {
                    removeLabelIds: [label.id],
                },
            });
            
            return {
                content: [{ 
                    type: "text", 
                    text: `Successfully removed label "${labelName}" from email ${messageId}` 
                }],
            };
        } catch (error) {
            throw new Error(`Failed to remove label: ${error instanceof Error ? error.message : 'Unknown error'}`);
        }
    }

    if (request.params.name === "create_label") {
        const labelName = request.params.arguments?.labelName as string;
        const backgroundColor = request.params.arguments?.backgroundColor as string | undefined;
        const textColor = request.params.arguments?.textColor as string | undefined;
        
        if (!labelName) {
            throw new Error("Missing required parameter: labelName");
        }
        
        try {
            const gmail = await getGmailClient();
            
            // Check if label already exists
            const labelsResponse = await gmail.users.labels.list({ userId: 'me' });
            const existingLabel = labelsResponse.data.labels?.find(l => l.name === labelName);
            
            if (existingLabel) {
                return {
                    content: [{ 
                        type: "text", 
                        text: `Label "${labelName}" already exists with ID: ${existingLabel.id}` 
                    }],
                };
            }
            
            // Prepare color object - Gmail requires both backgroundColor and textColor
            // Gmail API expects colors WITH # prefix
            let color: any = null;
            if (backgroundColor) {
                // Ensure color has # prefix
                const bgColor = backgroundColor.startsWith('#') ? backgroundColor.toLowerCase() : `#${backgroundColor.toLowerCase()}`;
                
                // Set default text color based on background brightness if not provided
                let txtColor = textColor 
                    ? (textColor.startsWith('#') ? textColor.toLowerCase() : `#${textColor.toLowerCase()}`)
                    : '#ffffff'; // Default to white text
                
                // If background is light, use black text for better contrast
                const bgColorNoHash = bgColor.replace('#', '');
                if (bgColorNoHash === 'fbbc04' || bgColorNoHash === 'fff9c4' || bgColorNoHash === 'fbe983' || bgColorNoHash === 'ff9800' || bgColorNoHash === 'ff6d01') { // Yellow/Orange/light colors
                    txtColor = '#000000'; // Black text
                }
                
                color = {
                    backgroundColor: bgColor,
                    textColor: txtColor,
                };
            }
            
            // Create the label
            const createResponse = await gmail.users.labels.create({
                userId: 'me',
                requestBody: {
                    name: labelName,
                    labelListVisibility: 'labelShow',
                    messageListVisibility: 'show',
                    ...(color && { color }),
                },
            });
            
            const createdColor = createResponse.data.color;
            const colorInfo = createdColor 
                ? ` (Background: #${createdColor.backgroundColor}, Text: #${createdColor.textColor})`
                : '';
            
            return {
                content: [{ 
                    type: "text", 
                    text: `Successfully created label "${labelName}" with ID: ${createResponse.data.id}${colorInfo}` 
                }],
            };
        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : String(error);
            const errorDetails = error instanceof Error && 'response' in error 
                ? JSON.stringify((error as any).response?.data || {}, null, 2)
                : '';
            throw new Error(`Failed to create label: ${errorMessage}${errorDetails ? `\nDetails: ${errorDetails}` : ''}`);
        }
    }

    if (request.params.name === "list_labels") {
        try {
            const gmail = await getGmailClient();
            const labelsResponse = await gmail.users.labels.list({ userId: 'me' });
            const labels = labelsResponse.data.labels || [];
            
            if (labels.length === 0) {
                return {
                    content: [{ 
                        type: "text", 
                        text: `No labels found.` 
                    }],
                };
            }
            
            const labelList = labels.map((label) => {
                const colorInfo = label.color 
                    ? ` (Color: bg=${label.color.backgroundColor || 'default'}, text=${label.color.textColor || 'default'})`
                    : '';
                return `- ${label.name} (ID: ${label.id})${colorInfo}`;
            }).join('\n');
            
            return {
                content: [{ 
                    type: "text", 
                    text: `Gmail Labels:\n\n${labelList}\n\nTotal: ${labels.length} labels` 
                }],
            };
        } catch (error) {
            throw new Error(`Failed to list labels: ${error instanceof Error ? error.message : 'Unknown error'}`);
        }
    }

    if (request.params.name === "update_label") {
        const labelId = request.params.arguments?.labelId as string;
        const labelName = request.params.arguments?.labelName as string | undefined;
        const backgroundColor = request.params.arguments?.backgroundColor as string | undefined;
        const textColor = request.params.arguments?.textColor as string | undefined;
        
        if (!labelId) {
            throw new Error("Missing required parameter: labelId");
        }
        
        try {
            const gmail = await getGmailClient();
            
            // First, get the current label to preserve existing values
            const currentLabel = await gmail.users.labels.get({
                userId: 'me',
                id: labelId,
            });
            
            // Prepare update object
            const updateBody: any = {};
            if (labelName) {
                updateBody.name = labelName;
            }
            
            // Prepare color object - preserve existing colors if not provided
            // Gmail API only allows specific predefined colors
            if (backgroundColor || textColor) {
                updateBody.color = {};
                
                // Preserve existing colors or set defaults
                const existingColor = currentLabel.data.color;
                
                if (backgroundColor) {
                    // Try to get Gmail-approved color
                    const gmailColor = getGmailColor(backgroundColor);
                    
                    if (gmailColor) {
                        updateBody.color.backgroundColor = gmailColor.backgroundColor;
                        // Use provided text color or default from palette
                        if (textColor) {
                            const textGmailColor = getGmailColor(textColor);
                            updateBody.color.textColor = textGmailColor?.textColor || gmailColor.textColor;
                        } else {
                            updateBody.color.textColor = gmailColor.textColor;
                        }
                    } else {
                        throw new Error(`Color "${backgroundColor}" is not in Gmail's allowed palette. Use: yellow, orange, red, blue, green, purple, pink, teal, or hex codes like #fbe983, #ffad47, etc.`);
                    }
                } else if (existingColor?.backgroundColor) {
                    // Preserve existing background color
                    updateBody.color.backgroundColor = existingColor.backgroundColor;
                    if (textColor) {
                        const textGmailColor = getGmailColor(textColor);
                        updateBody.color.textColor = textGmailColor?.textColor || existingColor.textColor || '#ffffff';
                    } else if (existingColor?.textColor) {
                        updateBody.color.textColor = existingColor.textColor;
                    } else {
                        updateBody.color.textColor = '#ffffff';
                    }
                }
            }
            
            // Update the label
            const updateResponse = await gmail.users.labels.patch({
                userId: 'me',
                id: labelId,
                requestBody: updateBody,
            });
            
            const updatedColor = updateResponse.data.color;
            const colorInfo = updatedColor 
                ? ` (Background: #${updatedColor.backgroundColor || 'default'}, Text: #${updatedColor.textColor || 'default'})`
                : '';
            
            return {
                content: [{ 
                    type: "text", 
                    text: `Successfully updated label "${updateResponse.data.name || labelId}"${colorInfo}` 
                }],
            };
        } catch (error) {
            // Provide more detailed error information
            const errorMessage = error instanceof Error ? error.message : String(error);
            const errorDetails = error instanceof Error && 'response' in error 
                ? JSON.stringify((error as any).response?.data || {}, null, 2)
                : '';
            
            throw new Error(`Failed to update label: ${errorMessage}${errorDetails ? `\nDetails: ${errorDetails}` : ''}`);
        }
    }

    if (request.params.name === "process_job_emails_to_tracker") {
        const timeFrameHours = request.params.arguments?.timeFrameHours as number;
        let spreadsheetId = request.params.arguments?.spreadsheetId as string | undefined;
        const spreadsheetName = (request.params.arguments?.spreadsheetName as string) || 'dima job tracker';
        const jobsTabName = (request.params.arguments?.jobsTabName as string) || 'jobs';
        const applicationsTabName = (request.params.arguments?.applicationsTabName as string) || 'Job Applications';
        const interviewsTabName = (request.params.arguments?.interviewsTabName as string) || 'Job Interviews';
        const rejectionsTabName = (request.params.arguments?.rejectionsTabName as string) || 'Job Rejections';
        const rejectionLabelName = (request.params.arguments?.rejectionLabelName as string) || 'Job Rejections';
        
        if (!timeFrameHours || timeFrameHours <= 0) {
            throw new Error("timeFrameHours must be a positive number");
        }
        
        const results: string[] = [];
        results.push(`🚀 Processing job emails from the last ${timeFrameHours} hours...\n`);
        
        try {
            // Step 1: Find or use the spreadsheet
            if (!spreadsheetId) {
                results.push(`📋 Searching for spreadsheet: "${spreadsheetName}"...`);
                const spreadsheet = await findSpreadsheetByName(spreadsheetName);
                
                if (!spreadsheet) {
                    throw new Error(`Spreadsheet "${spreadsheetName}" not found. Please provide spreadsheetId or check the name.`);
                }
                
                spreadsheetId = spreadsheet.id;
                results.push(`✅ Found spreadsheet: "${spreadsheet.name}" (ID: ${spreadsheetId})\n`);
            } else {
                results.push(`📋 Using provided spreadsheet ID: ${spreadsheetId}\n`);
            }
            
            // Step 2: Read emails from specified timeframe using our reusable function
            results.push(`📧 Fetching emails from the last ${timeFrameHours} hours...`);
            
            // Search for job-related emails
            const jobSearchTerms = [
                'application', 'interview', 'position', 'role', 'job', 'opportunity',
                'recruiter', 'hiring', 'candidate', 'resume', 'thank you for'
            ].join(' OR ');
            
            const emails = await readEmailsInternal(timeFrameHours, undefined, 100, `(${jobSearchTerms})`);
            results.push(`   Found ${emails.length} potential job-related emails\n`);
            
            if (emails.length === 0) {
                return {
                    content: [{
                        type: "text",
                        text: results.join('\n') + '\n\n✅ No job-related emails found in the specified timeframe.'
                    }],
                };
            }
            
            // Step 3: Classify emails
            results.push(`🔍 Classifying emails...\n`);
            const classifiedEmails = {
                applications: [] as Array<EmailData & { company: string; position: string }>,
                interviews: [] as Array<EmailData & { company: string; position: string }>,
                rejections: [] as Array<EmailData & { company: string; position: string }>,
            };
            
            for (const email of emails) {
                const classification = classifyEmail(email.subject, email.body, email.from);
                
                if (classification !== 'unknown') {
                    const enriched = {
                        ...email,
                        company: extractCompanyName(email.from, email.subject),
                        position: extractPosition(email.subject, email.body),
                    };
                    
                    if (classification === 'application') {
                        classifiedEmails.applications.push(enriched);
                    } else if (classification === 'interview') {
                        classifiedEmails.interviews.push(enriched);
                    } else if (classification === 'rejection') {
                        classifiedEmails.rejections.push(enriched);
                    }
                }
            }
            
            results.push(`   📝 Applications: ${classifiedEmails.applications.length}`);
            results.push(`   💬 Interviews: ${classifiedEmails.interviews.length}`);
            results.push(`   ❌ Rejections: ${classifiedEmails.rejections.length}\n`);
            
            // Step 4: Write to appropriate tabs using our reusable functions
            let totalAdded = 0;
            
            // Write applications
            if (classifiedEmails.applications.length > 0) {
                results.push(`📝 Writing ${classifiedEmails.applications.length} application(s) to "${applicationsTabName}" tab...`);
                
                const nextRow = await getNextRowInSheet(spreadsheetId, applicationsTabName);
                const applicationRows = classifiedEmails.applications.map(email => [
                    formatDateForSheet(email.date),
                    email.company,
                    email.position,
                    email.subject,
                    email.from,
                    email.link,
                ]);
                
                await writeToSheetInternal(spreadsheetId, `${applicationsTabName}!A${nextRow}`, applicationRows);
                
                totalAdded += classifiedEmails.applications.length;
                results.push(`   ✅ Added ${classifiedEmails.applications.length} row(s)\n`);
            }
            
            // Write interviews
            if (classifiedEmails.interviews.length > 0) {
                results.push(`💬 Writing ${classifiedEmails.interviews.length} interview(s) to "${interviewsTabName}" tab...`);
                
                const nextRow = await getNextRowInSheet(spreadsheetId, interviewsTabName);
                const interviewRows = classifiedEmails.interviews.map(email => [
                    formatDateForSheet(email.date),
                    email.company,
                    email.position,
                    email.subject,
                    email.from,
                    email.link,
                ]);
                
                await writeToSheetInternal(spreadsheetId, `${interviewsTabName}!A${nextRow}`, interviewRows);
                
                totalAdded += classifiedEmails.interviews.length;
                results.push(`   ✅ Added ${classifiedEmails.interviews.length} row(s)\n`);
            }
            
            // Write rejections and add labels
            if (classifiedEmails.rejections.length > 0) {
                results.push(`❌ Processing ${classifiedEmails.rejections.length} rejection(s)...`);
                
                const nextRow = await getNextRowInSheet(spreadsheetId, rejectionsTabName);
                const rejectionRows = classifiedEmails.rejections.map(email => [
                    formatDateForSheet(email.date),
                    email.company,
                    email.position,
                    email.subject,
                    email.from,
                    email.link,
                ]);
                
                await writeToSheetInternal(spreadsheetId, `${rejectionsTabName}!A${nextRow}`, rejectionRows);
                
                totalAdded += classifiedEmails.rejections.length;
                results.push(`   ✅ Added ${classifiedEmails.rejections.length} row(s) to spreadsheet`);
                
                // Add labels using our reusable function
                results.push(`   🏷️  Adding "${rejectionLabelName}" label to rejection emails...`);
                let labelsAdded = 0;
                
                for (const email of classifiedEmails.rejections) {
                    try {
                        await addLabelToEmailInternal(email.id, rejectionLabelName);
                        labelsAdded++;
                    } catch (error) {
                        console.error(`Failed to add label to ${email.id}:`, error);
                    }
                }
                results.push(`   ✅ Added label to ${labelsAdded} email(s)\n`);
            }
            
            // Step 5: Open the spreadsheet using our reusable function
            results.push(`🌐 Opening spreadsheet in browser...`);
            await openSpreadsheetInternal(spreadsheetId);
            
            // Summary
            results.push(`\n✅ Processing complete!`);
            results.push(`   📊 Total emails processed: ${emails.length}`);
            results.push(`   📝 Applications added: ${classifiedEmails.applications.length}`);
            results.push(`   💬 Interviews added: ${classifiedEmails.interviews.length}`);
            results.push(`   ❌ Rejections added: ${classifiedEmails.rejections.length}`);
            results.push(`   📋 Total rows added: ${totalAdded}`);
            
            return {
                content: [{
                    type: "text",
                    text: results.join('\n')
                }],
            };
            
        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : String(error);
            throw new Error(`Failed to process job emails: ${errorMessage}`);
        }
    }

    throw new Error("Tool not found");
});

// 4. Start the server using "stdio" (standard input/output)
const transport = new StdioServerTransport();
await server.connect(transport);