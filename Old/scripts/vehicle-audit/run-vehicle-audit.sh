#!/bin/bash
# Vehicle Data Audit Script
# Runs comprehensive audit on organization 9d91c088-5941-40d7-8ff0-7bcd104fd563
# Output: Markdown report with findings

set -e

# Default configuration
ORG_ID="9d91c088-5941-40d7-8ff0-7bcd104fd563"
DB_HOST="${DB_HOST:-100.85.131.14}"
DB_PORT="${DB_PORT:-5432}"
DB_USER="${DB_USER:-postgres}"
DB_NAME="${DB_NAME:-dobacksoft_prod_1}"
OUTPUT_FILE="${OUTPUT_FILE:-vehicle-audit-report.md}"
SQL_SCRIPT="$(dirname "$0")/vehicle-audit.sql"

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

print_header() {
    echo -e "${BLUE}"
    echo "════════════════════════════════════════════════════════════════"
    echo "  VEHICLE DATA AUDIT"
    echo "  Organization: $ORG_ID"
    echo "  Database: $DB_NAME@$DB_HOST:$DB_PORT"
    echo "  Output: $OUTPUT_FILE"
    echo "════════════════════════════════════════════════════════════════"
    echo -e "${NC}"
}

print_step() {
    echo -e "${YELLOW}[→] $1${NC}"
}

print_success() {
    echo -e "${GREEN}[✓] $1${NC}"
}

print_error() {
    echo -e "${RED}[✗] $1${NC}"
}

# Check dependencies
check_dependencies() {
    print_step "Checking dependencies..."
    
    if ! command -v psql &> /dev/null; then
        print_error "psql not found. Please install PostgreSQL client."
        exit 1
    fi
    
    if [ ! -f "$SQL_SCRIPT" ]; then
        print_error "SQL script not found: $SQL_SCRIPT"
        exit 1
    fi
    
    print_success "All dependencies available"
}

# Test database connection
test_connection() {
    print_step "Testing database connection..."
    
    if PGPASSWORD="${PGPASSWORD:-cosigein}" psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d "$DB_NAME" -c "SELECT 1;" &> /dev/null; then
        print_success "Database connection successful"
    else
        print_error "Cannot connect to database. Check credentials and network."
        echo "Set PGPASSWORD environment variable or check Tailscale connection."
        exit 1
    fi
}

# Generate markdown report from SQL output
generate_report() {
    print_step "Generating audit report..."
    
    # Create temporary file for raw SQL output
    RAW_OUTPUT=$(mktemp)
    
    # Run SQL audit
    PGPASSWORD="${PGPASSWORD:-cosigein}" psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d "$DB_NAME" \
        -v org_id="'$ORG_ID'" \
        -f "$SQL_SCRIPT" \
        --tuples-only \
        --pset footer=off \
        > "$RAW_OUTPUT" 2>/dev/null
    
    # Convert to markdown
    cat > "$OUTPUT_FILE" << EOF
# Vehicle Data Audit Report

**Organization ID:** \`$ORG_ID\`
**Database:** \`$DB_NAME@$DB_HOST:$DB_PORT\`
**Generated:** $(date)

## Executive Summary

EOF

    # Process each section
    CURRENT_SECTION=""
    SECTION_CONTENT=""
    
    while IFS= read -r line; do
        # Check for section headers
        if [[ "$line" =~ ^"=== "(.*)" ==="$ ]]; then
            # Write previous section if exists
            if [ -n "$CURRENT_SECTION" ]; then
                echo "### $CURRENT_SECTION" >> "$OUTPUT_FILE"
                echo '```' >> "$OUTPUT_FILE"
                echo "$SECTION_CONTENT" >> "$OUTPUT_FILE"
                echo '```' >> "$OUTPUT_FILE"
                echo "" >> "$OUTPUT_FILE"
            fi
            
            # Start new section
            CURRENT_SECTION="${BASH_REMATCH[1]}"
            SECTION_CONTENT=""
        elif [[ -n "$line" && ! "$line" =~ ^[[:space:]]*$ ]]; then
            # Add data line
            if [ -n "$SECTION_CONTENT" ]; then
                SECTION_CONTENT+=$'\n'
            fi
            SECTION_CONTENT+="$line"
        fi
    done < "$RAW_OUTPUT"
    
    # Write final section
    if [ -n "$CURRENT_SECTION" ]; then
        echo "### $CURRENT_SECTION" >> "$OUTPUT_FILE"
        echo '```' >> "$OUTPUT_FILE"
        echo "$SECTION_CONTENT" >> "$OUTPUT_FILE"
        echo '```' >> "$OUTPUT_FILE"
    fi
    
    # Add recommendations
    cat >> "$OUTPUT_FILE" << EOF

## Recommendations

### Critical Issues
- Review any sessions with >10 roll/pitch anomalies
- Investigate SIF calculation errors (>0.1 difference)
- Check GPS coordinate validity for NULL/invalid values

### Data Quality Improvements
1. **Sensor Calibration:** Verify accelerometer/gyroscope calibration
2. **Data Validation:** Add frontend/backend validation for measurement ranges
3. **Gap Detection:** Implement real-time monitoring for data gaps
4. **Error Logging:** Add detailed logging for calculation errors

### Next Steps
1. Run detailed analysis on flagged sessions
2. Cross-reference with vehicle maintenance records
3. Check CAN bus data for sensor failures
4. Verify GPS module functionality

## Technical Notes

- **Anomaly Thresholds:** Roll/Pitch > ±45° flagged, > ±60° critical
- **SIF Tolerance:** ±0.1 difference allowed
- **GPS Accuracy:** > 50m considered low accuracy
- **Data Gaps:** > 100ms gaps between measurements

EOF

    # Clean up
    rm -f "$RAW_OUTPUT"
    
    print_success "Report generated: $OUTPUT_FILE"
    
    # Show quick summary
    echo ""
    echo "=== QUICK SUMMARY ==="
    grep -A 10 "Basic Statistics" "$OUTPUT_FILE" || echo "No statistics found"
}

# Main execution
main() {
    print_header
    check_dependencies
    test_connection
    generate_report
    
    echo ""
    print_success "Audit completed successfully!"
    echo "Review the report at: $OUTPUT_FILE"
}

# Handle command line arguments
while [[ $# -gt 0 ]]; do
    case $1 in
        --org)
            ORG_ID="$2"
            shift 2
            ;;
        --host)
            DB_HOST="$2"
            shift 2
            ;;
        --port)
            DB_PORT="$2"
            shift 2
            ;;
        --user)
            DB_USER="$2"
            shift 2
            ;;
        --db)
            DB_NAME="$2"
            shift 2
            ;;
        --output)
            OUTPUT_FILE="$2"
            shift 2
            ;;
        --help)
            echo "Usage: $0 [OPTIONS]"
            echo "Options:"
            echo "  --org ID        Organization ID (default: $ORG_ID)"
            echo "  --host HOST     Database host (default: $DB_HOST)"
            echo "  --port PORT     Database port (default: $DB_PORT)"
            echo "  --user USER     Database user (default: $DB_USER)"
            echo "  --db DATABASE   Database name (default: $DB_NAME)"
            echo "  --output FILE   Output file (default: $OUTPUT_FILE)"
            echo "  --help          Show this help"
            exit 0
            ;;
        *)
            echo "Unknown option: $1"
            exit 1
            ;;
    esac
done

# Run main function
main