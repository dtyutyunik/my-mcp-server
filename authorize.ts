import { google } from 'googleapis';
import { readFileSync, writeFileSync, existsSync } from 'fs';
import { join } from 'path';
import { exec } from 'child_process';
import { promisify } from 'util';
import * as readline from 'readline';

const execAsync = promisify(exec);
const TOKEN_PATH = join(process.cwd(), 'token.json');
const CREDENTIALS_PATH = join(process.cwd(), 'credentials.json');

async function authorize() {
    if (!existsSync(CREDENTIALS_PATH)) {
        throw new Error('credentials.json not found. Please rename your OAuth credentials file to credentials.json');
    }

    const credentials = JSON.parse(readFileSync(CREDENTIALS_PATH, 'utf8'));
    const { client_secret, client_id, redirect_uris } = credentials.installed || credentials.web;
    const oAuth2Client = new google.auth.OAuth2(client_id, client_secret, redirect_uris[0]);

    // Check if we already have a token
    if (existsSync(TOKEN_PATH)) {
        console.log('Token already exists. Delete token.json if you want to re-authorize.');
        return;
    }

    // Get authorization URL
    const authUrl = oAuth2Client.generateAuthUrl({
        access_type: 'offline',
        scope: [
            'https://www.googleapis.com/auth/spreadsheets',
            'https://www.googleapis.com/auth/drive.readonly',
            'https://www.googleapis.com/auth/gmail.modify'
        ],
    });

    console.log('Authorize this app by visiting this url:', authUrl);
    console.log('\nOpening browser...');
    
    // Open browser automatically
    await execAsync(`open "${authUrl}"`);
    
    // Wait for user to paste the code
    const rl = readline.createInterface({
        input: process.stdin,
        output: process.stdout,
    });

    return new Promise<void>((resolve, reject) => {
        rl.question('\nAfter authorizing, you\'ll be redirected to a URL like:\nhttp://localhost/?code=XXXXX&scope=...\n\nPaste the full redirect URL here (or just the code parameter): ', async (answer) => {
            rl.close();
            
            try {
                // Extract code from URL or use the answer directly if it's just the code
                let code = answer.trim();
                
                // If it's a full URL, extract the code parameter
                if (code.includes('code=')) {
                    const url = new URL(code);
                    code = url.searchParams.get('code') || code;
                }
                
                if (!code) {
                    throw new Error('No authorization code provided');
                }

                // Exchange code for token
                const { tokens } = await oAuth2Client.getToken(code);
                oAuth2Client.setCredentials(tokens);
                
                // Store the token
                writeFileSync(TOKEN_PATH, JSON.stringify(tokens, null, 2));
                console.log('Token stored to', TOKEN_PATH);
                console.log('Authorization successful!');
                
                resolve();
            } catch (error) {
                reject(error);
            }
        });
    });
}

authorize().catch(console.error);