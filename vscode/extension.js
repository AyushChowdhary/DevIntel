const vscode=require('vscode')
const site='https://devintel1.onrender.com/'
exports.activate=context=>{
  context.subscriptions.push(
    vscode.commands.registerCommand('devintel.open',async()=>{
      const input=await vscode.window.showInputBox({
        prompt:'Enter owner/repository to prefill DevIntel in your browser. Never include a token.',
        placeHolder:'AyushChowdhary/DevIntel',
        validateInput:value=>/^[\w-]+\/[\w.-]+$/.test(value)?undefined:'Enter owner/repository'
      })
      if(input&&/^[\w-]+\/[\w.-]+$/.test(input))
        await vscode.env.openExternal(vscode.Uri.parse(site+'#repo='+input))
    }),
    vscode.commands.registerCommand('devintel.references',async()=>{
      const editor=vscode.window.activeTextEditor
      if(!editor)return vscode.window.showInformationMessage('Open a source file first.')
      const range=editor.selection.isEmpty?editor.document.getWordRangeAtPosition(editor.selection.active):editor.selection
      const query=range&&editor.document.getText(range)
      if(!query||query.length>160||/[\r\n]/.test(query))return vscode.window.showInformationMessage('Select a short symbol or phrase.')
      await vscode.commands.executeCommand('workbench.action.findInFiles',{query,isRegex:false,triggerSearch:true})
    })
  )
}
