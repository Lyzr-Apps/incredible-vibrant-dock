'use client'

import { useState, useRef } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog'
import { Progress } from '@/components/ui/progress'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ChevronDown, ChevronUp, Menu, LogOut, Upload, Play, CheckCircle, AlertCircle, Clock } from 'lucide-react'

interface Lead {
  id: string
  name: string
  email: string
  company: string
  title?: string
  industry?: string
  company_size?: string
  employee_count?: number
  recent_news?: string
  pain_points?: string[]
  email_subject?: string
  email_body?: string
  status?: 'pending' | 'enriched' | 'personalized' | 'approved' | 'sent' | 'failed'
}

interface CampaignRecord {
  id: string
  name: string
  date: string
  leads_count: number
  status: 'completed' | 'failed'
  success_rate: number
  emails_sent: number
}

interface Notification {
  id: string
  type: 'success' | 'error' | 'info' | 'warning'
  message: string
  visible: boolean
}

const ENRICHMENT_AGENT_ID = '6902b5e20c12dba4cbb8343b'
const PERSONALIZATION_AGENT_ID = '6902b602cb70cd01d307865d'
const DELIVERY_AGENT_ID = '6902b613de7c6b951ae00f92'
const MANAGER_AGENT_ID = '6902b6380c12dba4cbb8343c'

export default function HomePage() {
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [currentView, setCurrentView] = useState('upload')
  const [leads, setLeads] = useState<Lead[]>([])
  const [selectedLeads, setSelectedLeads] = useState<Set<string>>(new Set())
  const [enrichmentProgress, setEnrichmentProgress] = useState(0)
  const [personalizationProgress, setPersonalizationProgress] = useState(0)
  const [deliveryProgress, setDeliveryProgress] = useState(0)
  const [isProcessing, setIsProcessing] = useState(false)
  const [expandedRows, setExpandedRows] = useState<Set<string>>(new Set())
  const [editingLead, setEditingLead] = useState<Lead | null>(null)
  const [campaignHistory, setCampaignHistory] = useState<CampaignRecord[]>([])
  const [notifications, setNotifications] = useState<Notification[]>([])
  const [csvFile, setCsvFile] = useState<File | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const showNotification = (type: 'success' | 'error' | 'info' | 'warning', message: string) => {
    const id = Date.now().toString()
    setNotifications((prev) => [...prev, { id, type, message, visible: true }])
    setTimeout(() => {
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, visible: false } : n))
      )
      setTimeout(() => {
        setNotifications((prev) => prev.filter((n) => n.id !== id))
      }, 300)
    }, 4000)
  }

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    if (!file.name.endsWith('.csv')) {
      showNotification('error', 'Please upload a CSV file')
      return
    }

    setCsvFile(file)
    const reader = new FileReader()
    reader.onload = (event) => {
      try {
        const csv = event.target?.result as string
        const lines = csv.split('\n')
        const headers = lines[0].split(',').map((h) => h.trim().toLowerCase())

        const newLeads: Lead[] = []
        for (let i = 1; i < lines.length; i++) {
          if (!lines[i].trim()) continue
          const values = lines[i].split(',').map((v) => v.trim())
          const lead: Lead = {
            id: `lead_${Date.now()}_${i}`,
            name: values[headers.indexOf('name')] || '',
            email: values[headers.indexOf('email')] || '',
            company: values[headers.indexOf('company')] || '',
            title: values[headers.indexOf('title')] || '',
            status: 'pending',
          }

          if (!lead.name || !lead.email || !lead.company) {
            showNotification('warning', `Row ${i}: Missing required fields (name, email, company)`)
            continue
          }

          if (!lead.email.match(/^[^\s@]+@[^\s@]+\.[^\s@]+$/)) {
            showNotification('warning', `Row ${i}: Invalid email format`)
            continue
          }

          newLeads.push(lead)
        }

        if (newLeads.length === 0) {
          showNotification('error', 'No valid leads found in CSV')
          return
        }

        setLeads(newLeads)
        setSelectedLeads(new Set(newLeads.map((l) => l.id)))
        showNotification('success', `Uploaded ${newLeads.length} leads`)
      } catch (error) {
        showNotification('error', 'Error parsing CSV file')
      }
    }
    reader.readAsText(file)
  }

  const callAgent = async (agentId: string, message: string): Promise<any> => {
    try {
      const response = await fetch('/api/agent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message,
          agent_id: agentId,
        }),
      })

      const data = await response.json()
      if (!data.success) {
        throw new Error(data.error || 'Agent request failed')
      }
      return data
    } catch (error) {
      console.error('Agent call failed:', error)
      throw error
    }
  }

  const enrichAndGenerateEmails = async () => {
    if (leads.length === 0) {
      showNotification('error', 'Please upload leads first')
      return
    }

    const selectedLeadsList = leads.filter((l) => selectedLeads.has(l.id))
    if (selectedLeadsList.length === 0) {
      showNotification('error', 'Please select at least one lead')
      return
    }

    setIsProcessing(true)
    setCurrentView('review')

    try {
      const leadsJson = JSON.stringify(selectedLeadsList)

      setEnrichmentProgress(0)
      const enrichmentMessage = `Enrich the following leads with company intelligence via Apollo API. Provide industry, company size, employee count, recent news, and pain points:\n\n${leadsJson}`

      const enrichmentResponse = await callAgent(ENRICHMENT_AGENT_ID, enrichmentMessage)
      const enrichedData = enrichmentResponse.response

      setEnrichmentProgress(100)
      const enrichedLeads = enrichedData?.enriched_leads || []

      setPersonalizationProgress(0)
      const personalizationMessage = `Generate hyper-personalized email subject and body (150-250 words) for each of these enriched leads. Reference their company news and pain points:\n\n${JSON.stringify(enrichedLeads)}`

      const personalizationResponse = await callAgent(PERSONALIZATION_AGENT_ID, personalizationMessage)
      const emailData = personalizationResponse.response

      setPersonalizationProgress(100)
      const personalizedEmails = emailData?.personalized_emails || []

      const enrichedLeadsWithEmails = enrichedLeads.map((lead: any) => {
        const email = personalizedEmails.find((e: any) => e.email === lead.email)
        return {
          ...lead,
          email_subject: email?.email_content?.subject || '',
          email_body: email?.email_content?.body || '',
          status: 'personalized',
        }
      })

      setLeads(enrichedLeadsWithEmails)
      showNotification('success', `Enriched and personalized ${enrichedLeadsWithEmails.length} leads`)
    } catch (error) {
      showNotification('error', 'Error during enrichment and personalization')
      console.error(error)
    } finally {
      setIsProcessing(false)
    }
  }

  const toggleRowExpand = (leadId: string) => {
    const newExpanded = new Set(expandedRows)
    if (newExpanded.has(leadId)) {
      newExpanded.delete(leadId)
    } else {
      newExpanded.add(leadId)
    }
    setExpandedRows(newExpanded)
  }

  const toggleLeadSelection = (leadId: string) => {
    const newSelected = new Set(selectedLeads)
    if (newSelected.has(leadId)) {
      newSelected.delete(leadId)
    } else {
      newSelected.add(leadId)
    }
    setSelectedLeads(newSelected)
  }

  const toggleSelectAll = () => {
    if (selectedLeads.size === leads.length) {
      setSelectedLeads(new Set())
    } else {
      setSelectedLeads(new Set(leads.map((l) => l.id)))
    }
  }

  const updateLead = (updatedLead: Lead) => {
    setLeads(leads.map((l) => (l.id === updatedLead.id ? updatedLead : l)))
    setEditingLead(null)
    showNotification('success', 'Lead updated successfully')
  }

  const approveAndSend = async () => {
    const approvedLeads = leads.filter((l) => selectedLeads.has(l.id) && l.status === 'personalized')

    if (approvedLeads.length === 0) {
      showNotification('error', 'No approved leads to send')
      return
    }

    setIsProcessing(true)

    try {
      setDeliveryProgress(0)
      const deliveryMessage = `Send the following personalized emails via Gmail and track delivery status:\n\n${JSON.stringify(approvedLeads)}`

      const deliveryResponse = await callAgent(DELIVERY_AGENT_ID, deliveryMessage)
      const deliveryData = deliveryResponse.response

      setDeliveryProgress(100)

      const campaignId = `camp_${Date.now()}`
      const campaignRecord: CampaignRecord = {
        id: campaignId,
        name: `Campaign ${new Date().toLocaleDateString()}`,
        date: new Date().toLocaleString(),
        leads_count: approvedLeads.length,
        status: 'completed',
        success_rate: deliveryData?.success_rate || 1.0,
        emails_sent: deliveryData?.emails_sent || approvedLeads.length,
      }

      setCampaignHistory((prev) => [campaignRecord, ...prev])

      const failedLeads = deliveryData?.failed_deliveries || []
      const successLeads = approvedLeads.filter((l) => !failedLeads.some((f: any) => f.email === l.email))

      setLeads(
        leads.map((l) => ({
          ...l,
          status: successLeads.some((s) => s.id === l.id) ? 'sent' : l.status === 'personalized' && failedLeads.some((f: any) => f.email === l.email) ? 'failed' : l.status,
        }))
      )

      showNotification('success', `Campaign sent successfully! ${successLeads.length} emails delivered`)
      setCurrentView('history')
    } catch (error) {
      showNotification('error', 'Error sending campaign')
      console.error(error)
    } finally {
      setIsProcessing(false)
    }
  }

  return (
    <div className="flex h-screen bg-white">
      {/* Sidebar */}
      <div
        className={`${sidebarOpen ? 'w-64' : 'w-20'} bg-gray-50 border-r border-gray-200 transition-all duration-300 flex flex-col`}
      >
        <div className="p-4 border-b border-gray-200 flex items-center justify-between">
          {sidebarOpen && <h1 className="text-lg font-bold text-gray-900">LeadFlow</h1>}
          <button
            onClick={() => setSidebarOpen(!sidebarOpen)}
            className="p-1 hover:bg-gray-200 rounded text-gray-700"
          >
            <Menu size={20} />
          </button>
        </div>

        <nav className="flex-1 p-4 space-y-2">
          {[
            { id: 'upload', label: 'Upload Leads', icon: Upload },
            { id: 'review', label: 'Review & Approve', icon: CheckCircle },
            { id: 'history', label: 'Campaign History', icon: Clock },
          ].map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => setCurrentView(id)}
              className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg transition-colors ${
                currentView === id
                  ? 'bg-blue-100 text-blue-700'
                  : 'text-gray-700 hover:bg-gray-200'
              }`}
            >
              <Icon size={20} />
              {sidebarOpen && <span className="text-sm font-medium">{label}</span>}
            </button>
          ))}
        </nav>

        <div className="p-4 border-t border-gray-200">
          {sidebarOpen && <p className="text-xs text-gray-600 mb-3">SDR Portal</p>}
          <button className="w-full flex items-center gap-3 px-3 py-2 text-gray-700 hover:bg-gray-200 rounded-lg">
            <LogOut size={20} />
            {sidebarOpen && <span className="text-sm">Logout</span>}
          </button>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="bg-white border-b border-gray-200 px-8 py-4">
          <h2 className="text-2xl font-bold text-gray-900">
            {currentView === 'upload' && 'Upload Leads'}
            {currentView === 'review' && 'Review & Approve'}
            {currentView === 'history' && 'Campaign History'}
          </h2>
          <p className="text-sm text-gray-600 mt-1">
            {currentView === 'upload' && 'Import CSV file with lead data'}
            {currentView === 'review' && 'Review enriched leads and personalized emails'}
            {currentView === 'history' && 'View past campaigns and metrics'}
          </p>
        </div>

        {/* Content Area */}
        <div className="flex-1 overflow-auto p-8">
          {/* Upload View */}
          {currentView === 'upload' && (
            <div className="max-w-4xl mx-auto space-y-6">
              <Card>
                <CardHeader>
                  <CardTitle>Upload CSV File</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div
                    onClick={() => fileInputRef.current?.click()}
                    className="border-2 border-dashed border-gray-300 rounded-lg p-8 text-center cursor-pointer hover:border-blue-500 hover:bg-blue-50 transition-colors"
                  >
                    <Upload className="mx-auto mb-2 text-gray-400" size={32} />
                    <p className="text-gray-900 font-medium">Click to upload or drag and drop</p>
                    <p className="text-sm text-gray-600">CSV file (name, email, company, title)</p>
                  </div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".csv"
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                  {csvFile && (
                    <p className="text-sm text-green-700 bg-green-50 p-3 rounded">
                      File selected: {csvFile.name}
                    </p>
                  )}
                </CardContent>
              </Card>

              {leads.length > 0 && (
                <Card>
                  <CardHeader>
                    <CardTitle>Uploaded Leads ({leads.length})</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-2 max-h-96 overflow-auto">
                      {leads.map((lead) => (
                        <div
                          key={lead.id}
                          className="flex items-center gap-3 p-3 bg-gray-50 rounded-lg"
                        >
                          <Checkbox
                            checked={selectedLeads.has(lead.id)}
                            onCheckedChange={() => toggleLeadSelection(lead.id)}
                          />
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-gray-900 truncate">{lead.name}</p>
                            <p className="text-xs text-gray-600 truncate">{lead.email}</p>
                            <p className="text-xs text-gray-600 truncate">{lead.company}</p>
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="mt-4 pt-4 border-t border-gray-200 flex gap-3">
                      <Button
                        variant="outline"
                        onClick={toggleSelectAll}
                        className="flex-1"
                      >
                        {selectedLeads.size === leads.length ? 'Deselect All' : 'Select All'}
                      </Button>
                      <Button
                        onClick={enrichAndGenerateEmails}
                        disabled={selectedLeads.size === 0 || isProcessing}
                        className="flex-1 bg-blue-600 hover:bg-blue-700 text-white"
                      >
                        {isProcessing ? 'Processing...' : 'Enrich & Generate Emails'}
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              )}
            </div>
          )}

          {/* Review View */}
          {currentView === 'review' && (
            <div className="max-w-6xl mx-auto space-y-6">
              {leads.length > 0 && (
                <>
                  {enrichmentProgress > 0 && (
                    <Card>
                      <CardHeader>
                        <CardTitle className="text-base">Processing Progress</CardTitle>
                      </CardHeader>
                      <CardContent className="space-y-4">
                        <div>
                          <div className="flex items-center justify-between mb-2">
                            <span className="text-sm font-medium text-gray-700">Enrichment</span>
                            <span className="text-sm text-gray-600">{enrichmentProgress}%</span>
                          </div>
                          <Progress value={enrichmentProgress} className="h-2" />
                        </div>
                        <div>
                          <div className="flex items-center justify-between mb-2">
                            <span className="text-sm font-medium text-gray-700">Personalization</span>
                            <span className="text-sm text-gray-600">{personalizationProgress}%</span>
                          </div>
                          <Progress value={personalizationProgress} className="h-2" />
                        </div>
                        <div>
                          <div className="flex items-center justify-between mb-2">
                            <span className="text-sm font-medium text-gray-700">Delivery</span>
                            <span className="text-sm text-gray-600">{deliveryProgress}%</span>
                          </div>
                          <Progress value={deliveryProgress} className="h-2" />
                        </div>
                      </CardContent>
                    </Card>
                  )}

                  <Card>
                    <CardHeader>
                      <div className="flex items-center justify-between">
                        <CardTitle>Review Enriched Leads</CardTitle>
                        <div className="flex gap-2">
                          <Button variant="outline" onClick={toggleSelectAll}>
                            {selectedLeads.size === leads.length ? 'Deselect All' : 'Select All'}
                          </Button>
                        </div>
                      </div>
                    </CardHeader>
                    <CardContent>
                      <div className="space-y-2">
                        {leads.map((lead) => (
                          <div key={lead.id} className="border border-gray-200 rounded-lg">
                            <div className="p-4 flex items-center gap-4 bg-gray-50 cursor-pointer hover:bg-gray-100 transition-colors"
                              onClick={() => toggleRowExpand(lead.id)}>
                              <Checkbox
                                checked={selectedLeads.has(lead.id)}
                                onCheckedChange={(e) => {
                                  e.stopPropagation?.()
                                  toggleLeadSelection(lead.id)
                                }}
                                onClick={(e) => e.stopPropagation()}
                              />
                              <div className="flex-1 min-w-0">
                                <p className="text-sm font-medium text-gray-900">{lead.name}</p>
                                <p className="text-xs text-gray-600">{lead.email}</p>
                              </div>
                              <div className="flex items-center gap-2">
                                <span className={`text-xs px-2 py-1 rounded-full font-medium ${
                                  lead.status === 'sent' ? 'bg-green-100 text-green-700' :
                                  lead.status === 'failed' ? 'bg-red-100 text-red-700' :
                                  'bg-blue-100 text-blue-700'
                                }`}>
                                  {lead.status}
                                </span>
                                {expandedRows.has(lead.id) ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                              </div>
                            </div>

                            {expandedRows.has(lead.id) && (
                              <div className="p-4 border-t border-gray-200 bg-white space-y-4">
                                <div className="grid grid-cols-2 gap-4">
                                  <div>
                                    <p className="text-xs font-semibold text-gray-700 uppercase">Company</p>
                                    <p className="text-sm text-gray-900">{lead.company}</p>
                                  </div>
                                  <div>
                                    <p className="text-xs font-semibold text-gray-700 uppercase">Title</p>
                                    <p className="text-sm text-gray-900">{lead.title || '-'}</p>
                                  </div>
                                  <div>
                                    <p className="text-xs font-semibold text-gray-700 uppercase">Industry</p>
                                    <p className="text-sm text-gray-900">{lead.industry || '-'}</p>
                                  </div>
                                  <div>
                                    <p className="text-xs font-semibold text-gray-700 uppercase">Company Size</p>
                                    <p className="text-sm text-gray-900">{lead.company_size || '-'}</p>
                                  </div>
                                </div>

                                {lead.recent_news && (
                                  <div>
                                    <p className="text-xs font-semibold text-gray-700 uppercase mb-1">Recent News</p>
                                    <p className="text-sm text-gray-700 bg-gray-50 p-2 rounded">{lead.recent_news}</p>
                                  </div>
                                )}

                                {lead.pain_points && lead.pain_points.length > 0 && (
                                  <div>
                                    <p className="text-xs font-semibold text-gray-700 uppercase mb-1">Pain Points</p>
                                    <div className="flex flex-wrap gap-2">
                                      {lead.pain_points.map((point, idx) => (
                                        <span key={idx} className="text-xs bg-amber-100 text-amber-700 px-2 py-1 rounded">
                                          {point}
                                        </span>
                                      ))}
                                    </div>
                                  </div>
                                )}

                                {lead.email_subject && (
                                  <div>
                                    <p className="text-xs font-semibold text-gray-700 uppercase mb-1">Email Subject</p>
                                    <p className="text-sm text-gray-900 bg-blue-50 p-2 rounded border border-blue-200">{lead.email_subject}</p>
                                  </div>
                                )}

                                {lead.email_body && (
                                  <div>
                                    <p className="text-xs font-semibold text-gray-700 uppercase mb-1">Email Body</p>
                                    <p className="text-sm text-gray-700 bg-gray-50 p-2 rounded border border-gray-200 max-h-32 overflow-auto">
                                      {lead.email_body}
                                    </p>
                                  </div>
                                )}

                                <div className="flex gap-2 pt-4 border-t border-gray-200">
                                  <EditLeadModal lead={lead} onSave={updateLead} />
                                </div>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>

                      <div className="mt-6 pt-6 border-t border-gray-200 flex gap-3">
                        <Button
                          variant="outline"
                          onClick={() => setCurrentView('upload')}
                        >
                          Back to Upload
                        </Button>
                        <ApproveAndSendDialog
                          approvedCount={selectedLeads.size}
                          onConfirm={approveAndSend}
                          disabled={selectedLeads.size === 0 || isProcessing}
                          isProcessing={isProcessing}
                        />
                      </div>
                    </CardContent>
                  </Card>
                </>
              )}

              {leads.length === 0 && (
                <Card>
                  <CardContent className="p-12 text-center">
                    <AlertCircle size={48} className="mx-auto mb-4 text-gray-400" />
                    <p className="text-gray-600">No leads to review. Start by uploading a CSV file.</p>
                    <Button
                      onClick={() => setCurrentView('upload')}
                      className="mt-4 bg-blue-600 hover:bg-blue-700 text-white"
                    >
                      Go to Upload
                    </Button>
                  </CardContent>
                </Card>
              )}
            </div>
          )}

          {/* History View */}
          {currentView === 'history' && (
            <div className="max-w-4xl mx-auto space-y-6">
              <Card>
                <CardHeader>
                  <CardTitle>Campaign History</CardTitle>
                </CardHeader>
                <CardContent>
                  {campaignHistory.length > 0 ? (
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Campaign</TableHead>
                          <TableHead>Date</TableHead>
                          <TableHead>Leads</TableHead>
                          <TableHead>Sent</TableHead>
                          <TableHead>Success Rate</TableHead>
                          <TableHead>Status</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {campaignHistory.map((campaign) => (
                          <TableRow key={campaign.id}>
                            <TableCell className="font-medium text-gray-900">{campaign.name}</TableCell>
                            <TableCell className="text-sm text-gray-600">{campaign.date}</TableCell>
                            <TableCell className="text-sm text-gray-900">{campaign.leads_count}</TableCell>
                            <TableCell className="text-sm text-gray-900">{campaign.emails_sent}</TableCell>
                            <TableCell className="text-sm text-gray-900">{(campaign.success_rate * 100).toFixed(1)}%</TableCell>
                            <TableCell>
                              <span className={`text-xs px-2 py-1 rounded-full font-medium ${
                                campaign.status === 'completed'
                                  ? 'bg-green-100 text-green-700'
                                  : 'bg-red-100 text-red-700'
                              }`}>
                                {campaign.status}
                              </span>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  ) : (
                    <div className="text-center py-12">
                      <Clock className="mx-auto mb-4 text-gray-400" size={48} />
                      <p className="text-gray-600">No campaigns yet. Start by uploading leads and sending a campaign.</p>
                      <Button
                        onClick={() => setCurrentView('upload')}
                        className="mt-4 bg-blue-600 hover:bg-blue-700 text-white"
                      >
                        Create Campaign
                      </Button>
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          )}
        </div>
      </div>

      {/* Notifications */}
      <div className="fixed bottom-8 right-8 space-y-3 pointer-events-none">
        {notifications.map((notif) => (
          <div
            key={notif.id}
            className={`pointer-events-auto p-4 rounded-lg text-white font-medium text-sm transition-all transform ${
              notif.visible ? 'translate-y-0 opacity-100' : 'translate-y-2 opacity-0'
            } ${
              notif.type === 'success' ? 'bg-green-600' :
              notif.type === 'error' ? 'bg-red-600' :
              notif.type === 'warning' ? 'bg-amber-600' :
              'bg-blue-600'
            }`}
          >
            {notif.message}
          </div>
        ))}
      </div>
    </div>
  )
}

function EditLeadModal({ lead, onSave }: { lead: Lead; onSave: (lead: Lead) => void }) {
  const [isOpen, setIsOpen] = useState(false)
  const [formData, setFormData] = useState(lead)

  const handleSave = () => {
    onSave(formData)
    setIsOpen(false)
  }

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" className="flex-1 text-blue-600 border-blue-300 hover:bg-blue-50">
          Edit
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Edit Lead</DialogTitle>
          <DialogDescription>Update lead information and email content</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label htmlFor="name" className="text-xs font-semibold text-gray-700">Name</Label>
              <Input
                id="name"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                className="mt-1"
              />
            </div>
            <div>
              <Label htmlFor="email" className="text-xs font-semibold text-gray-700">Email</Label>
              <Input
                id="email"
                type="email"
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                className="mt-1"
              />
            </div>
            <div>
              <Label htmlFor="company" className="text-xs font-semibold text-gray-700">Company</Label>
              <Input
                id="company"
                value={formData.company}
                onChange={(e) => setFormData({ ...formData, company: e.target.value })}
                className="mt-1"
              />
            </div>
            <div>
              <Label htmlFor="title" className="text-xs font-semibold text-gray-700">Title</Label>
              <Input
                id="title"
                value={formData.title || ''}
                onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                className="mt-1"
              />
            </div>
          </div>

          <div>
            <Label htmlFor="email_subject" className="text-xs font-semibold text-gray-700">Email Subject</Label>
            <Input
              id="email_subject"
              value={formData.email_subject || ''}
              onChange={(e) => setFormData({ ...formData, email_subject: e.target.value })}
              className="mt-1"
            />
          </div>

          <div>
            <Label htmlFor="email_body" className="text-xs font-semibold text-gray-700">Email Body</Label>
            <Textarea
              id="email_body"
              value={formData.email_body || ''}
              onChange={(e) => setFormData({ ...formData, email_body: e.target.value })}
              className="mt-1 resize-none"
              rows={6}
            />
          </div>

          <div className="flex gap-2 justify-end pt-4 border-t border-gray-200">
            <Button variant="outline" onClick={() => setIsOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleSave} className="bg-blue-600 hover:bg-blue-700 text-white">
              Save Changes
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}

function ApproveAndSendDialog({
  approvedCount,
  onConfirm,
  disabled,
  isProcessing,
}: {
  approvedCount: number
  onConfirm: () => void
  disabled: boolean
  isProcessing: boolean
}) {
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button
          disabled={disabled}
          className="flex-1 bg-green-600 hover:bg-green-700 text-white"
        >
          {isProcessing ? 'Sending...' : `Approve & Send (${approvedCount})`}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Approve and Send Campaign</AlertDialogTitle>
          <AlertDialogDescription>
            You are about to send personalized emails to {approvedCount} lead{approvedCount !== 1 ? 's' : ''}. This action cannot be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div className="bg-blue-50 p-3 rounded border border-blue-200 text-sm text-blue-900">
          Emails will be sent via Gmail using your configured account. Delivery status will be tracked.
        </div>
        <div className="flex gap-3">
          <AlertDialogCancel className="text-gray-700 border-gray-300">
            Cancel
          </AlertDialogCancel>
          <AlertDialogAction
            onClick={onConfirm}
            disabled={isProcessing}
            className="bg-green-600 hover:bg-green-700 text-white"
          >
            {isProcessing ? 'Sending...' : 'Confirm & Send'}
          </AlertDialogAction>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  )
}
