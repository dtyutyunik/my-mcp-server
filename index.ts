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
            const sheets = await getSheetsClient();
            await sheets.spreadsheets.values.update({
                spreadsheetId,
                range,
                valueInputOption: 'RAW',
                requestBody: { values },
            });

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
            // Calculate date for query (N days ago)
            const date = new Date();
            date.setDate(date.getDate() - days);
            const dateStr = `${date.getFullYear()}/${String(date.getMonth() + 1).padStart(2, '0')}/${String(date.getDate()).padStart(2, '0')}`;
            
            const gmail = await getGmailClient();
            
            // List messages
            const listResponse = await gmail.users.messages.list({
                userId: 'me',
                q: `after:${dateStr}`,
                maxResults: maxResults,
            });
            
            const messages = listResponse.data.messages || [];
            
            if (messages.length === 0) {
                return {
                    content: [{ 
                        type: "text", 
                        text: `No emails found in the last ${days} days.` 
                    }],
                };
            }
            
            // Get full details for each message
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
                
                // Extract email body (prefer text/plain over text/html)
                let body = '';
                let snippet = message.snippet || '';
                
                const extractBody = (part: any, preferText: boolean = true): string => {
                    const mimeType = part.mimeType || '';
                    
                    // If this is a text part, extract it
                    if (part.body?.data && (mimeType === 'text/plain' || mimeType === 'text/html')) {
                        const decoded = Buffer.from(part.body.data, 'base64').toString('utf-8');
                        // Prefer plain text, but use HTML if that's all we have
                        if (mimeType === 'text/plain' || (!preferText && mimeType === 'text/html')) {
                            return decoded;
                        }
                    }
                    
                    // Recursively check parts
                    if (part.parts) {
                        // First try to find text/plain
                        let textBody = '';
                        let htmlBody = '';
                        
                        for (const p of part.parts) {
                            const extracted = extractBody(p, preferText);
                            if (p.mimeType === 'text/plain') {
                                textBody = extracted;
                            } else if (p.mimeType === 'text/html') {
                                htmlBody = extracted;
                            }
                        }
                        
                        return textBody || htmlBody || part.parts.map((p: any) => extractBody(p, preferText)).join('\n');
                    }
                    
                    return '';
                };
                
                if (message.payload) {
                    body = extractBody(message.payload);
                    // If we got HTML, try to extract plain text (simple approach)
                    if (body && message.payload.mimeType === 'text/html') {
                        // For now, just use the HTML - Claude can handle it
                        // In the future, could add HTML stripping
                    }
                }
                
                const dateHeader = getHeader('Date');
                const fromHeader = getHeader('From');
                const subjectHeader = getHeader('Subject');
                const messageId = message.id || '';
                
                return {
                    id: messageId,
                    date: dateHeader,
                    from: fromHeader,
                    subject: subjectHeader,
                    body: body || snippet,
                    snippet: snippet,
                    link: `https://mail.google.com/mail/u/0/#inbox/${messageId}`,
                    threadId: message.threadId || '',
                };
            });
            
            const emails = (await Promise.all(emailPromises)).filter(e => e !== null);
            
            // Format emails for display with full body for AI analysis
            const emailList = emails.map((email, index) => {
                if (!email) return '';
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
            
            // Also create a summary
            const summary = emails.map((email, index) => {
                if (!email) return '';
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
            const gmail = await getGmailClient();
            
            // First, get or create the label
            let labelId: string;
            const labelsResponse = await gmail.users.labels.list({ userId: 'me' });
            const existingLabel = labelsResponse.data.labels?.find(l => l.name === labelName);
            
            if (existingLabel && existingLabel.id) {
                labelId = existingLabel.id;
            } else {
                // Create the label if it doesn't exist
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

    throw new Error("Tool not found");
});

// 4. Start the server using "stdio" (standard input/output)
const transport = new StdioServerTransport();
await server.connect(transport);