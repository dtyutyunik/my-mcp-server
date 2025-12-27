# MCP Server - Gmail & Google Sheets Integration

A Model Context Protocol (MCP) server that integrates Gmail and Google Sheets with Claude Desktop, enabling AI-powered email management and job application tracking.

## Features

- **Gmail Integration**: Read emails, filter job applications, add/remove labels, create and update labels with colors
- **Google Sheets**: Read, write, and list spreadsheets
- **Google Drive**: List all Google Sheets in your Drive
- **Job Application Tracking**: Automatically detect and track job application emails

## Tools Available

### Gmail Tools
- `read_emails` - Read emails from the last N days
- `read_job_application_emails` - Filter and read job application confirmation emails
- `open_email` - Open a Gmail email in your browser
- `add_email_label` - Add a label to an email
- `remove_email_label` - Remove a label from an email
- `create_label` - Create a new Gmail label with optional color
- `list_labels` - List all Gmail labels
- `update_label` - Update label name and/or colors

### Google Sheets Tools
- `read_google_sheet` - Read data from a Google Sheet
- `write_google_sheet` - Write data to a Google Sheet
- `list_google_sheets` - List all sheets (tabs) in a spreadsheet
- `list_all_google_sheets` - List all Google Sheets in your Drive
- `open_google_sheets` - Open Google Sheets in your browser

## Setup

### Prerequisites

- Node.js (v18 or higher)
- TypeScript
- Google Cloud Project with APIs enabled
- Claude Desktop

### Installation

1. **Clone the repository**:
   ```bash
   git clone <your-repo-url>
   cd my-mcp-server
   ```

2. **Install dependencies**:
   ```bash
   npm install
   ```

3. **Set up Google Cloud Project**:
   - Go to [Google Cloud Console](https://console.cloud.google.com/)
   - Create a new project or select an existing one
   - Enable the following APIs:
     - Google Sheets API
     - Google Drive API
     - Gmail API
   - Create OAuth 2.0 credentials:
     - Go to APIs & Services → Credentials
     - Create Credentials → OAuth client ID
     - Application type: Desktop app
     - Download the JSON file

4. **Configure OAuth credentials**:
   - Rename the downloaded OAuth credentials file to `credentials.json`
   - Place it in the project root directory
   - **DO NOT commit this file to Git**

5. **Authorize the application**:
   ```bash
   npx tsc
   node authorize.js
   ```
   - Follow the prompts to authorize the app
   - This will create `token.json` (also not committed to Git)

6. **Configure Claude Desktop**:
   - Open Claude Desktop
   - Go to Settings → Developer
   - Click "Edit Config"
   - Add your server configuration:
     ```json
     {
       "mcpServers": {
         "my-mcp-server": {
           "command": "node",
           "args": [
             "/absolute/path/to/my-mcp-server/index.js"
           ]
         }
       }
     }
     ```
   - Replace `/absolute/path/to/my-mcp-server/index.js` with your actual path

7. **Restart Claude Desktop**:
   - Quit completely and reopen
   - Go to Settings → Connectors → my-mcp-server
   - Allow the tools you want to use

## Usage

### Reading Job Application Emails

Ask Claude:
```
Read my job application emails from the last 5 days and update my job tracker spreadsheet
```

### Creating Labels

```
Create a label called "Job Applications" with orange background
```

### Updating Labels

```
Update the "Job Applications" label to have a yellow background
```

## Gmail Label Colors

The following colors are supported (use color names or hex codes):

- **Yellow**: `yellow`, `#fbe983`, `#ffeb3b`
- **Orange**: `orange`, `#ffad47`, `#ff9800`
- **Red**: `red`, `#ea4335`
- **Blue**: `blue`, `#1a73e8`
- **Green**: `green`, `#34a853`
- **Purple**: `purple`, `#9c27b0`
- **Pink**: `pink`, `#e91e63`
- **Teal**: `teal`, `#009688`

## Security Notes

- **Never commit** `token.json` or `credentials.json` to version control
- These files contain sensitive OAuth tokens and credentials
- If accidentally committed, revoke and regenerate credentials immediately

## Development

### Compiling TypeScript

```bash
npx tsc
```

### Project Structure

```
my-mcp-server/
├── index.ts              # Main server implementation
├── authorize.ts          # OAuth authorization script
├── package.json          # Dependencies
├── tsconfig.json         # TypeScript configuration
├── credentials.json      # OAuth credentials (not in repo)
└── token.json            # OAuth tokens (not in repo)
```

## Troubleshooting

### "Gmail API has not been used" error
- Enable Gmail API in Google Cloud Console
- Wait a few minutes for changes to propagate

### "Drive API has not been used" error
- Enable Google Drive API in Google Cloud Console

### Authentication errors
- Delete `token.json` and run `node authorize.js` again
- Make sure you've added yourself as a test user in OAuth consent screen

### Label colors not working
- Gmail only allows specific predefined colors
- Use color names (yellow, orange) or supported hex codes
- See "Gmail Label Colors" section above

## License

ISC

