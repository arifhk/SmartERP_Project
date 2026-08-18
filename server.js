const express = require('express');
const multer = require('multer');
const cors = require('cors');
const PDFParser = require("pdf2json");
const path = require('path'); // ফাইল পাথ ঠিক করার জন্য

const app = express();
app.use(cors());

// ==========================================
// 🌐 HTML ফাইল ব্রাউজারে দেখানোর লজিক
// ==========================================
// এই ফোল্ডারের সব ফাইল যেন ব্রাউজার এক্সেস করতে পারে
app.use(express.static(__dirname));

// কেউ লিংকে ঢুকলে যেন সরাসরি আমাদের পেজটি ওপেন হয়
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'create-transfer.html'));
});

// ==========================================
// 🚀 পিডিএফ পার্সিং লজিক (আগের মতোই)
// ==========================================
const upload = multer({ storage: multer.memoryStorage() });

app.post('/api/upload-pdf', upload.single('challanFile'), (req, res) => {
    
    if (!req.file) {
        return res.status(400).json({ success: false, message: 'কোনো ফাইল সার্ভারে আসেনি!' });
    }

    const pdfParser = new PDFParser(this, 1);

    pdfParser.on("pdfParser_dataError", errData => {
        console.error("PDF Parsing Error:", errData.parserError);
        res.status(500).json({ success: false, message: 'পিডিএফ রিড করতে সমস্যা হয়েছে।' });
    });

    pdfParser.on("pdfParser_dataReady", pdfData => {
        try {
            const text = pdfParser.getRawTextContent();
            const challanNoMatch = text.match(/CHALLAN #\s*([A-Z0-9]+)/);
            const dateMatch = text.match(/CHALLAN DATE:\s*([\d-]+[A-Za-z]+-\d{4})/);
            const shopMatch = text.match(/TO \(Branch ID\):\s*(.+)/);

            let parsedData = {
                challanNo: challanNoMatch ? challanNoMatch[1] : 'জানা যায়নি',
                challanDate: dateMatch ? dateMatch[1] : 'জানা যায়নি',
                shopName: shopMatch ? shopMatch[1].replace(/\r/g, '').trim() : 'জানা যায়নি',
                products: []
            };

            const lines = text.split('\n');

            lines.forEach(line => {
                let cleanLine = line.replace(/\r/g, '').trim();
                if (/^\d+\s+[A-Z0-9]+/.test(cleanLine)) {
                    let parts = cleanLine.split(/\s+/);
                    let barcode = parts[1];
                    let userBarcode = "";
                    let itemCodeIndex = 2;

                    if (!parts[2].includes('-')) {
                        userBarcode = parts[2];
                        itemCodeIndex = 3;
                    }

                    let itemCode = parts[itemCodeIndex] || "";
                    let subCategory = parts[itemCodeIndex + 1] || ""; 
                    let nameEndIndex = parts.indexOf("PLUS", itemCodeIndex + 2);
                    let productName = parts.slice(itemCodeIndex + 2, nameEndIndex > -1 ? nameEndIndex : parts.length).join(" ");
                    let qtyStr = parts[parts.length - 2];
                    let qty = parseInt(qtyStr) || 0;

                    if (barcode && itemCode) {
                        parsedData.products.push({
                            barcode, userBarcode, itemCode, subCategory, productName, qty
                        });
                    }
                }
            });
            res.status(200).json({ success: true, data: parsedData });
        } catch (error) {
            console.error("Data Extraction Error:", error);
            res.status(500).json({ success: false, message: 'ডেটা পার্স করতে সমস্যা হয়েছে।' });
        }
    });

    pdfParser.parseBuffer(req.file.buffer);
});

// ক্লাউড সার্ভারের জন্য পোর্ট কনফিগারেশন
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log(`🚀 সার্ভার চালু হয়েছে: পোর্ট ${PORT}`);
});